from collections import defaultdict
from datetime import date
from typing import Dict, List
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.catalog.metadata_service import ensure_seed_catalog
from app.database.models.analytics import AggregatedStatistic
from app.database.models.catalog import ContentCatalog, Episode, Season
from app.database.models.watchlist import UserWatchlist
from app.integrations.metadata_provider import TMDBClient
from app.schemas.catalog import CatalogEpisodeSchema, CatalogItemSchema, CatalogSeasonSchema


def _parse_date(val: str | None) -> date | None:
    if not val:
        return None
    try:
        return date.fromisoformat(val[:10])
    except ValueError:
        return None


async def search_catalog(
    db: AsyncSession,
    query: str,
    media_type: str = "all",
) -> List[CatalogItemSchema]:
    await ensure_seed_catalog(db)

    stmt = select(ContentCatalog)
    if query.strip():
        stmt = stmt.where(ContentCatalog.title.ilike(f"%{query.strip()}%"))
    if media_type != "all":
        stmt = stmt.where(ContentCatalog.media_type == media_type)
    local_items = list((await db.scalars(stmt.limit(20))).all())

    provider = TMDBClient()
    if query.strip() and len(local_items) < 8:
        remote_rows = await provider.search_media(query=query, media_type=media_type)
        existing_titles = {item.title.lower() for item in local_items}
        existing_tmdb = {item.tmdb_id for item in local_items if item.tmdb_id is not None}

        for row in remote_rows:
            tid = row.get("tmdb_id")
            title_l = str(row["title"]).strip().lower()
            if (tid is not None and tid in existing_tmdb) or title_l in existing_titles:
                continue

            existing_db = None
            if tid is not None:
                existing_db = await db.scalar(select(ContentCatalog).where(ContentCatalog.tmdb_id == tid))
            if existing_db is None:
                existing_db = await db.scalar(
                    select(ContentCatalog).where(func.lower(ContentCatalog.title) == title_l)
                )

            if existing_db is None:
                new_item = ContentCatalog(
                    tmdb_id=tid,
                    media_type=row["media_type"],
                    title=row["title"],
                    original_title=row["title"],
                    overview=row.get("overview"),
                    poster_url=row.get("poster_url"),
                    release_date=_parse_date(row.get("release_date")),
                    total_seasons=1,
                    total_episodes=1,
                    genres=row.get("genres") or [],
                    keywords=row.get("keywords") or [title_l],
                    metadata_source=row.get("metadata_source", "live_api"),
                )
                db.add(new_item)
                await db.flush()
                local_items.append(new_item)
            else:
                local_items.append(existing_db)
            existing_titles.add(title_l)
        await db.commit()

    return [
        CatalogItemSchema(
            id=str(item.id),
            tmdb_id=item.tmdb_id,
            media_type=item.media_type,
            title=item.title,
            overview=item.overview,
            poster_url=item.poster_url,
            release_date=item.release_date,
            total_seasons=item.total_seasons or 1,
            total_episodes=item.total_episodes or 1,
            genres=list(item.genres or []),
            keywords=list(item.keywords or []),
            metadata_source=item.metadata_source,
        )
        for item in local_items
    ]


async def _hydrate_seasons_if_needed(db: AsyncSession, item: ContentCatalog) -> None:
    if item.seasons or item.media_type not in ("tv", "anime"):
        return
    live_episodes = await TMDBClient().fetch_tvmaze_episodes(item.title)
    if not live_episodes:
        return

    grouped: Dict[int, list] = defaultdict(list)
    for ep in live_episodes:
        s_num = int(ep.get("season") or 1)
        grouped[s_num].append(ep)

    for s_num in sorted(grouped.keys()):
        eps = grouped[s_num]
        season = Season(
            content_id=item.id,
            season_number=s_num,
            name=f"Season {s_num}",
            episode_count=len(eps),
        )
        db.add(season)
        await db.flush()
        for ep in eps:
            ep_num = int(ep.get("number") or 1)
            db.add(
                Episode(
                    season_id=season.id,
                    episode_number=ep_num,
                    title=str(ep.get("name") or f"Episode {ep_num}")[:300],
                    air_date=_parse_date(ep.get("airdate")),
                )
            )
    item.total_seasons = len(grouped)
    item.total_episodes = len(live_episodes)
    await db.commit()


async def get_catalog_details(db: AsyncSession, content_id: str) -> CatalogItemSchema:
    await ensure_seed_catalog(db)
    try:
        cid = uuid.UUID(content_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid content_id") from exc

    item = await db.scalar(
        select(ContentCatalog)
        .options(selectinload(ContentCatalog.seasons).selectinload(Season.episodes))
        .where(ContentCatalog.id == cid)
    )
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found")

    await _hydrate_seasons_if_needed(db, item)
    item = await db.scalar(
        select(ContentCatalog)
        .options(selectinload(ContentCatalog.seasons).selectinload(Season.episodes))
        .where(ContentCatalog.id == cid)
    )
    assert item is not None

    seasons_sorted = sorted(item.seasons, key=lambda s: s.season_number)
    return CatalogItemSchema(
        id=str(item.id),
        tmdb_id=item.tmdb_id,
        media_type=item.media_type,
        title=item.title,
        overview=item.overview,
        poster_url=item.poster_url,
        release_date=item.release_date,
        total_seasons=item.total_seasons or len(seasons_sorted) or 1,
        total_episodes=item.total_episodes or 1,
        genres=list(item.genres or []),
        keywords=list(item.keywords or []),
        metadata_source=item.metadata_source,
        seasons=[
            CatalogSeasonSchema(
                season_number=s.season_number,
                name=s.name,
                episode_count=s.episode_count,
                air_date=s.air_date,
                episodes=[
                    CatalogEpisodeSchema(
                        episode_number=e.episode_number,
                        title=e.title,
                        air_date=e.air_date,
                        overview=e.overview,
                    )
                    for e in sorted(s.episodes, key=lambda ep: ep.episode_number)
                ],
            )
            for s in seasons_sorted
        ],
    )


async def get_dynamic_suggestions(db: AsyncSession, user_id: uuid.UUID) -> dict:
    """Return dynamic titles, keywords, and domains derived from DB state for UI placeholders."""
    await ensure_seed_catalog(db)

    wl_rows = (
        await db.execute(
            select(ContentCatalog.title, ContentCatalog.keywords)
            .join(UserWatchlist, UserWatchlist.content_id == ContentCatalog.id)
            .where(UserWatchlist.user_id == user_id)
            .limit(5)
        )
    ).all()

    catalog_titles = (
        await db.scalars(select(ContentCatalog.title).order_by(ContentCatalog.created_at.desc()).limit(6))
    ).all()

    domains = (
        await db.scalars(
            select(AggregatedStatistic.domain)
            .where(AggregatedStatistic.user_id == user_id)
            .group_by(AggregatedStatistic.domain)
            .order_by(func.sum(AggregatedStatistic.items_analyzed).desc())
            .limit(3)
        )
    ).all()

    sample_titles = [r[0] for r in wl_rows] or list(catalog_titles)
    sample_keywords: List[str] = []
    for _, kws in wl_rows:
        for kw in (kws or []):
            if kw not in sample_keywords:
                sample_keywords.append(str(kw))
    if not sample_keywords and sample_titles:
        sample_keywords = [f"{sample_titles[0]} finale"]

    return {
        "suggested_titles": sample_titles[:3],
        "suggested_keyword": sample_keywords[0] if sample_keywords else "",
        "suggested_domain": domains[0] if domains else "",
    }
