from datetime import date, timedelta
from typing import Dict, List
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.analytics import AggregatedStatistic
from app.database.models.detection import DetectionEvent
from app.database.models.protection import ProtectedWebsite
from app.database.models.watchlist import UserWatchlist
from app.schemas.analytics import (
    AnalyticsOverviewSchema,
    DailyAnalyticsPointSchema,
    WebsiteAnalyticsPointSchema,
)


async def get_user_overview(db: AsyncSession, user_id: uuid.UUID) -> AnalyticsOverviewSchema:
    row = (
        await db.execute(
            select(
                func.coalesce(func.sum(AggregatedStatistic.pages_protected), 0),
                func.coalesce(func.sum(AggregatedStatistic.items_analyzed), 0),
                func.coalesce(func.sum(AggregatedStatistic.spoilers_detected), 0),
                func.coalesce(func.sum(AggregatedStatistic.spoilers_blocked), 0),
            ).where(AggregatedStatistic.user_id == user_id)
        )
    ).one()

    watchlist_count = await db.scalar(
        select(func.count(UserWatchlist.id)).where(UserWatchlist.user_id == user_id)
    )

    analyzed_domains = (
        await db.scalars(
            select(AggregatedStatistic.domain)
            .where(AggregatedStatistic.user_id == user_id)
            .distinct()
        )
    ).all()
    configured_domains = (
        await db.scalars(
            select(ProtectedWebsite.domain)
            .where(ProtectedWebsite.user_id == user_id)
            .distinct()
        )
    ).all()
    distinct_domains = set(analyzed_domains) | set(configured_domains)

    cat_rows = (
        await db.execute(
            select(DetectionEvent.category, func.count(DetectionEvent.id))
            .where(
                DetectionEvent.user_id == user_id,
                DetectionEvent.category != "none",
            )
            .group_by(DetectionEvent.category)
        )
    ).all()
    category_breakdown: Dict[str, int] = {str(c): int(cnt) for c, cnt in cat_rows}

    return AnalyticsOverviewSchema(
        pages_protected=int(row[0]),
        items_analyzed=int(row[1]),
        spoilers_detected=int(row[2]),
        spoilers_blocked=int(row[3]),
        active_watchlist_count=int(watchlist_count or 0),
        supported_websites_count=len(distinct_domains),
        category_breakdown=category_breakdown,
    )


async def get_user_daily(
    db: AsyncSession,
    user_id: uuid.UUID,
    days: int = 14,
) -> List[DailyAnalyticsPointSchema]:
    cutoff = date.today() - timedelta(days=max(days - 1, 0))
    rows = (
        await db.execute(
            select(
                AggregatedStatistic.stat_date,
                func.sum(AggregatedStatistic.items_analyzed),
                func.sum(AggregatedStatistic.spoilers_detected),
                func.sum(AggregatedStatistic.spoilers_blocked),
            )
            .where(
                AggregatedStatistic.user_id == user_id,
                AggregatedStatistic.stat_date >= cutoff,
            )
            .group_by(AggregatedStatistic.stat_date)
            .order_by(AggregatedStatistic.stat_date.asc())
        )
    ).all()
    return [
        DailyAnalyticsPointSchema(
            date=r[0],
            items_analyzed=int(r[1] or 0),
            spoilers_detected=int(r[2] or 0),
            spoilers_blocked=int(r[3] or 0),
        )
        for r in rows
    ]


async def get_user_websites(db: AsyncSession, user_id: uuid.UUID) -> List[WebsiteAnalyticsPointSchema]:
    rows = (
        await db.execute(
            select(
                AggregatedStatistic.domain,
                func.sum(AggregatedStatistic.items_analyzed),
                func.sum(AggregatedStatistic.spoilers_detected),
                func.sum(AggregatedStatistic.spoilers_blocked),
            )
            .where(AggregatedStatistic.user_id == user_id)
            .group_by(AggregatedStatistic.domain)
            .order_by(func.sum(AggregatedStatistic.spoilers_blocked).desc())
            .limit(20)
        )
    ).all()
    return [
        WebsiteAnalyticsPointSchema(
            domain=r[0],
            items_analyzed=int(r[1] or 0),
            spoilers_detected=int(r[2] or 0),
            spoilers_blocked=int(r[3] or 0),
        )
        for r in rows
    ]
