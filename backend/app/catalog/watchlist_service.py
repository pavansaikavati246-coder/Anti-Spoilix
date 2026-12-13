import uuid
from typing import List

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.catalog import ContentCatalog
from app.database.models.watchlist import UserContentProgress, UserWatchlist
from app.schemas.catalog import ProgressUpdateRequest, WatchlistAddRequest, WatchlistItemSchema


async def list_watchlist(db: AsyncSession, user_id: uuid.UUID) -> List[WatchlistItemSchema]:
    stmt = (
        select(UserWatchlist, ContentCatalog, UserContentProgress)
        .join(ContentCatalog, UserWatchlist.content_id == ContentCatalog.id)
        .outerjoin(
            UserContentProgress,
            (UserContentProgress.user_id == UserWatchlist.user_id)
            & (UserContentProgress.content_id == UserWatchlist.content_id),
        )
        .where(UserWatchlist.user_id == user_id)
        .order_by(UserWatchlist.updated_at.desc())
    )
    rows = (await db.execute(stmt)).all()
    items: List[WatchlistItemSchema] = []
    for wl, content, prog in rows:
        items.append(
            WatchlistItemSchema(
                id=str(wl.id),
                content_id=str(content.id),
                title=content.title,
                media_type=content.media_type,
                poster_url=content.poster_url,
                status=wl.status,
                current_season=prog.current_season if prog else 1,
                current_episode=prog.current_episode if prog else 0,
                reading_chapter=prog.reading_chapter if prog else 0,
                total_seasons=content.total_seasons,
                total_episodes=content.total_episodes,
                is_completed=prog.is_completed if prog else (wl.status == "completed"),
                updated_at=prog.updated_at if prog else wl.updated_at,
            )
        )
    return items


async def add_to_watchlist(
    db: AsyncSession,
    user_id: uuid.UUID,
    payload: WatchlistAddRequest,
) -> WatchlistItemSchema:
    content: ContentCatalog | None = None
    if payload.content_id:
        try:
            cid = uuid.UUID(payload.content_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid content_id") from exc
        content = await db.scalar(select(ContentCatalog).where(ContentCatalog.id == cid))
    elif payload.tmdb_id is not None:
        content = await db.scalar(select(ContentCatalog).where(ContentCatalog.tmdb_id == payload.tmdb_id))

    if content is None and payload.title:
        content = ContentCatalog(
            tmdb_id=payload.tmdb_id,
            media_type=payload.media_type,
            title=payload.title.strip(),
            original_title=payload.title.strip(),
            keywords=[payload.title.strip().lower()],
            metadata_source="user_custom",
        )
        db.add(content)
        await db.flush()

    if content is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Content not found")

    wl = await db.scalar(
        select(UserWatchlist).where(
            UserWatchlist.user_id == user_id,
            UserWatchlist.content_id == content.id,
        )
    )
    if wl is None:
        wl = UserWatchlist(user_id=user_id, content_id=content.id, status=payload.status)
        db.add(wl)
    else:
        wl.status = payload.status

    prog = await db.scalar(
        select(UserContentProgress).where(
            UserContentProgress.user_id == user_id,
            UserContentProgress.content_id == content.id,
        )
    )
    if prog is None:
        prog = UserContentProgress(
            user_id=user_id,
            content_id=content.id,
            current_season=1,
            current_episode=0,
            is_completed=(payload.status == "completed"),
        )
        db.add(prog)

    await db.commit()
    items = await list_watchlist(db, user_id)
    for item in items:
        if item.content_id == str(content.id):
            return item
    raise HTTPException(status_code=500, detail="Failed to retrieve created watchlist entry")


async def remove_from_watchlist(db: AsyncSession, user_id: uuid.UUID, watchlist_id: str) -> None:
    try:
        wid = uuid.UUID(watchlist_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid watchlist id") from exc

    wl = await db.scalar(
        select(UserWatchlist).where(UserWatchlist.id == wid, UserWatchlist.user_id == user_id)
    )
    if wl is None:
        raise HTTPException(status_code=404, detail="Watchlist entry not found")
    await db.delete(wl)
    await db.commit()


async def get_progress(db: AsyncSession, user_id: uuid.UUID, content_id: str) -> WatchlistItemSchema:
    items = await list_watchlist(db, user_id)
    for item in items:
        if item.content_id == content_id:
            return item
    raise HTTPException(status_code=404, detail="Progress entry not found for content")


async def update_progress(
    db: AsyncSession,
    user_id: uuid.UUID,
    content_id: str,
    payload: ProgressUpdateRequest,
) -> WatchlistItemSchema:
    try:
        cid = uuid.UUID(content_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid content_id") from exc

    content = await db.scalar(select(ContentCatalog).where(ContentCatalog.id == cid))
    if content is None:
        raise HTTPException(status_code=404, detail="Content not found")

    wl = await db.scalar(
        select(UserWatchlist).where(UserWatchlist.user_id == user_id, UserWatchlist.content_id == cid)
    )
    if wl is None:
        wl = UserWatchlist(user_id=user_id, content_id=cid, status=payload.status)
        db.add(wl)
    else:
        wl.status = "completed" if payload.is_completed else payload.status

    prog = await db.scalar(
        select(UserContentProgress).where(UserContentProgress.user_id == user_id, UserContentProgress.content_id == cid)
    )
    if prog is None:
        prog = UserContentProgress(user_id=user_id, content_id=cid)
        db.add(prog)

    prog.current_season = payload.current_season
    prog.current_episode = payload.current_episode
    prog.reading_chapter = payload.reading_chapter
    prog.is_completed = payload.is_completed or (payload.status == "completed")

    await db.commit()
    return await get_progress(db, user_id, content_id)
