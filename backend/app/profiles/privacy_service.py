import uuid
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.analytics import AggregatedStatistic, AnalyticsEvent
from app.database.models.audit import AuditLog
from app.database.models.detection import DetectionEvent, DetectionHistory


async def erase_user_detection_and_analytics_data(db: AsyncSession, user_id: uuid.UUID) -> dict:
    """Right-to-erasure deletion of detection history, events, and analytics aggregates."""
    await db.execute(delete(DetectionEvent).where(DetectionEvent.user_id == user_id))
    await db.execute(delete(DetectionHistory).where(DetectionHistory.user_id == user_id))
    await db.execute(delete(AggregatedStatistic).where(AggregatedStatistic.user_id == user_id))
    await db.execute(delete(AnalyticsEvent).where(AnalyticsEvent.user_id == user_id))
    db.add(
        AuditLog(
            actor_user_id=user_id,
            action="USER_DATA_ERASED",
            resource_type="privacy",
            resource_id=str(user_id),
            details={"scope": "detection_and_analytics"},
        )
    )
    await db.commit()
    return {"status": "erased", "user_id": str(user_id)}
