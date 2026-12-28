import base64
import io
from typing import List
from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.core.rate_limiter import enforce_rate_limit
from app.detection.context_builder import build_user_protection_context
from app.detection.detection_service import analyze_batch, list_detection_history
from app.detection.fingerprint import compute_fingerprint
from app.protection.policy_engine import resolve_two_way_policy
from app.schemas.detection import (
    BatchDetectionRequestSchema,
    BatchDetectionResponseSchema,
    DetectionDecisionSchema,
    DetectionHistoryEntrySchema,
    DetectionTextItemSchema,
    ImageAnalysisRequestSchema,
    ImageAnalysisResponseSchema,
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


@router.post("/analyze-image", response_model=ImageAnalysisResponseSchema)
async def analyze_image_spoiler(
    payload: ImageAnalysisRequestSchema,
    background_tasks: BackgroundTasks,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> ImageAnalysisResponseSchema:
    """Computer Vision + NLP media evaluation endpoint (respects fallback & non-spoiler character guard)."""
    visual_cues: List[str] = []
    if payload.image_base64:
        try:
            import importlib

            raw = base64.b64decode(payload.image_base64.split(",")[-1], validate=True)
            Image = importlib.import_module("PIL.Image")
            import numpy as np

            img = Image.open(io.BytesIO(raw)).convert("L").resize((64, 64))
            arr = np.asarray(img, dtype=float)
            edge_score = float(np.mean(np.abs(np.diff(arr, axis=1))))
            if edge_score > 14.0:
                visual_cues.append("high_contrast_text_or_title_overlay")
        except Exception:
            pass

    combined_text = " ".join(
        p for p in [payload.alt_text, payload.caption_text, payload.page_title] if p
    ).strip()

    if not combined_text:
        return ImageAnalysisResponseSchema(
            is_spoiler=False,
            protection_level="MILD",
            severity="non_spoiler",
            confidence=0.25,
            visual_cues=visual_cues,
            reason="insufficient_visual_context_no_spoiler_claim",
        )

    batch_req = BatchDetectionRequestSchema(
        domain=payload.domain,
        page_title=payload.page_title,
        items=[
            DetectionTextItemSchema(
                element_id="img_0",
                fingerprint=compute_fingerprint(combined_text),
                text=combined_text,
                context_title=payload.page_title,
                url=payload.image_url,
            )
        ],
    )
    resp = await analyze_batch(
        db=db,
        user_id=principal.user_id,
        payload=batch_req,
        background_tasks=background_tasks,
    )
    dec = resp.decisions[0]
    ctx = await build_user_protection_context(db, principal.user_id)
    void_ctx = bool(ctx)
    _ = resolve_two_way_policy(
        text=combined_text,
        domain=payload.domain,
        ml_prediction={"severity": dec.severity, "confidence": dec.confidence},
        context={"enabled": void_ctx},
    )

    level = (
        "HEAVY"
        if dec.severity == "major_spoiler" and dec.confidence >= 0.82
        else "MODERATE"
        if dec.severity in {"major_spoiler", "potential_spoiler"} and dec.confidence >= 0.62
        else "MILD"
    )
    return ImageAnalysisResponseSchema(
        is_spoiler=dec.is_spoiler,
        protection_level=level,
        severity=dec.severity,
        confidence=dec.confidence,
        detected_entities=dec.detected_entities,
        visual_cues=visual_cues,
        reason=dec.reason,
    )
