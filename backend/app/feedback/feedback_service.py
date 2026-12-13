from datetime import datetime, timezone
from typing import List
import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.audit import AuditLog
from app.database.models.detection import DetectionFeedback
from app.dataset.dataset_service import sync_feedback_to_dataset
from app.schemas.feedback import FeedbackCreateRequest, FeedbackResponseSchema


async def submit_feedback(
    db: AsyncSession,
    user_id: uuid.UUID,
    payload: FeedbackCreateRequest,
) -> FeedbackResponseSchema:
    event_uuid = None
    if payload.detection_event_id:
        try:
            event_uuid = uuid.UUID(payload.detection_event_id)
        except ValueError:
            event_uuid = None

    fb = DetectionFeedback(
        user_id=user_id,
        detection_event_id=event_uuid,
        text_fingerprint=payload.fingerprint,
        domain=payload.domain.lower(),
        feedback_type=payload.feedback_type,
        notes=payload.notes,
        review_status="pending",
    )
    db.add(fb)
    await db.commit()
    await db.refresh(fb)
    await sync_feedback_to_dataset(
        db=db,
        fingerprint=payload.fingerprint,
        feedback_type=payload.feedback_type,
        notes=payload.notes,
    )
    return FeedbackResponseSchema(
        id=str(fb.id),
        domain=fb.domain,
        feedback_type=fb.feedback_type,
        notes=fb.notes,
        review_status=fb.review_status,
        created_at=fb.created_at,
    )


async def list_all_feedback(db: AsyncSession, limit: int = 100) -> List[FeedbackResponseSchema]:
    rows = (
        await db.scalars(
            select(DetectionFeedback).order_by(DetectionFeedback.created_at.desc()).limit(limit)
        )
    ).all()
    return [
        FeedbackResponseSchema(
            id=str(r.id),
            domain=r.domain,
            feedback_type=r.feedback_type,
            notes=r.notes,
            review_status=r.review_status,
            created_at=r.created_at,
        )
        for r in rows
    ]


async def review_feedback(
    db: AsyncSession,
    feedback_id: str,
    reviewer_id: uuid.UUID,
    review_status: str,
) -> FeedbackResponseSchema:
    try:
        fid = uuid.UUID(feedback_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid feedback id") from exc

    fb = await db.scalar(select(DetectionFeedback).where(DetectionFeedback.id == fid))
    if fb is None:
        raise HTTPException(status_code=404, detail="Feedback entry not found")

    fb.review_status = review_status
    fb.reviewed_by = reviewer_id
    fb.reviewed_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_user_id=reviewer_id,
            action="FEEDBACK_REVIEWED",
            resource_type="detection_feedback",
            resource_id=str(fb.id),
            details={"review_status": review_status},
        )
    )
    await db.commit()
    await db.refresh(fb)
    return FeedbackResponseSchema(
        id=str(fb.id),
        domain=fb.domain,
        feedback_type=fb.feedback_type,
        notes=fb.notes,
        review_status=fb.review_status,
        created_at=fb.created_at,
    )
