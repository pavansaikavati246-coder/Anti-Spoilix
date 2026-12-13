from typing import List
from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.core.rate_limiter import enforce_rate_limit
from app.detection.detection_service import analyze_batch, list_detection_history
from app.detection.fingerprint import compute_fingerprint
from app.schemas.detection import (
    BatchDetectionRequestSchema,
    BatchDetectionResponseSchema,
    DetectionDecisionSchema,
    DetectionHistoryEntrySchema,
    DetectionTextItemSchema,
    SingleDetectionRequestSchema,
)

router = APIRouter(prefix="/detection", tags=["Detection"], dependencies=[Depends(enforce_rate_limit)])


@router.post("/analyze", response_model=DetectionDecisionSchema)
async def analyze_single(
    payload: SingleDetectionRequestSchema,
    background_tasks: BackgroundTasks,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> DetectionDecisionSchema:
    batch_req = BatchDetectionRequestSchema(
        domain=payload.domain,
        items=[
            DetectionTextItemSchema(
                element_id="single_0",
                fingerprint=compute_fingerprint(payload.text),
                text=payload.text,
                context_title=payload.context_title,
            )
        ],
    )
    resp = await analyze_batch(
        db=db, user_id=principal.user_id, payload=batch_req, background_tasks=background_tasks
    )
    return resp.decisions[0]


@router.post("/batch", response_model=BatchDetectionResponseSchema)
async def analyze_batch_route(
    payload: BatchDetectionRequestSchema,
    background_tasks: BackgroundTasks,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> BatchDetectionResponseSchema:
    return await analyze_batch(
        db=db, user_id=principal.user_id, payload=payload, background_tasks=background_tasks
    )


@router.get("/history", response_model=List[DetectionHistoryEntrySchema])
async def detection_history(
    limit: int = Query(default=50, ge=1, le=200),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[DetectionHistoryEntrySchema]:
    return await list_detection_history(db=db, user_id=principal.user_id, limit=limit)
