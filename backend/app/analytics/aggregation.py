from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.analytics import AggregatedStatistic
from app.database.models.detection import DetectionFeedback
from app.database.models.identity import User


async def get_system_aggregates(db: AsyncSession) -> dict:
    total_users = await db.scalar(select(func.count(User.id))) or 0
    active_users = await db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    stats = (
        await db.execute(
            select(
                func.coalesce(func.sum(AggregatedStatistic.items_analyzed), 0),
                func.coalesce(func.sum(AggregatedStatistic.spoilers_detected), 0),
                func.coalesce(func.sum(AggregatedStatistic.spoilers_blocked), 0),
            )
        )
    ).one()
    fp_reports = (
        await db.scalar(
            select(func.count(DetectionFeedback.id)).where(
                DetectionFeedback.feedback_type == "false_positive"
            )
        )
        or 0
    )
    return {
        "registered_users": int(total_users),
        "active_users": int(active_users),
        "total_items_analyzed": int(stats[0]),
        "total_spoilers_detected": int(stats[1]),
        "total_spoilers_blocked": int(stats[2]),
        "false_positive_reports": int(fp_reports),
    }
