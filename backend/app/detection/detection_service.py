from datetime import date
import time
from typing import Any, Dict, List, Optional, TypedDict
import uuid

from fastapi import BackgroundTasks, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.database.models.analytics import AggregatedStatistic, AnalyticsEvent
from app.database.models.catalog import ContentCatalog
from app.database.models.detection import DetectionEvent, DetectionHistory, Spoiler
from app.dataset.dataset_service import (
    enrich_captured_samples_with_gemini,
    save_live_captured_samples,
)
from app.detection.batch_processor import classify_with_cache
from app.detection.context_builder import build_user_protection_context
from app.detection.fingerprint import compute_fingerprint
from app.integrations.gemini_client import GeminiClient
from app.monitoring.metrics import metrics_store
from app.protection.policy_engine import evaluate_protection_policy
from app.schemas.detection import (
    BatchDetectionRequestSchema,
    BatchDetectionResponseSchema,
    DetectionDecisionSchema,
    DetectionHistoryEntrySchema,
)


class _NormalizedItem(TypedDict):
    element_id: str
    fingerprint: str
    text: str
    context_title: Optional[str]


async def analyze_batch(
    db: AsyncSession,
    user_id: uuid.UUID,
    payload: BatchDetectionRequestSchema,
    background_tasks: Optional[BackgroundTasks] = None,
) -> BatchDetectionResponseSchema:
    t0 = time.perf_counter()
    request_id = f"req_{uuid.uuid4().hex[:16]}"
    user_ctx = await build_user_protection_context(db, user_id)

    normalized_items: List[_NormalizedItem] = []
    for item in payload.items:
        fp = item.fingerprint or compute_fingerprint(item.text)
        normalized_items.append(
            {
                "element_id": item.element_id,
                "fingerprint": fp,
                "text": item.text,
                "context_title": item.context_title or payload.page_title,
            }
        )

    try:
        model_version, mode, pred_map, _ = await classify_with_cache([dict(x) for x in normalized_items])
    except Exception as exc:
        metrics_store.record_inference_error()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"AI inference service unavailable: {exc}",
        ) from exc

    decisions: List[DetectionDecisionSchema] = []
    capture_candidates: List[Dict[str, Any]] = []
    spoiler_count = 0
    blocked_count = 0

    title_to_content_id = {
        entry["title"].lower(): uuid.UUID(entry["content_id"])
        for entry in user_ctx.get("watchlist", [])
    }

    consent = user_ctx.get("consent", {})
    store_history = bool(consent.get("store_minimal_history", True))
    analytics_opt_in = bool(consent.get("analytics_opt_in", True))

    history_row = None
    if store_history:
        history_row = DetectionHistory(
            user_id=user_id,
            request_id=request_id,
            domain=payload.domain.lower(),
            model_version=model_version,
            mode=mode,
            item_count=len(normalized_items),
            spoiler_count=0,
            blocked_count=0,
            latency_ms=0.0,
        )
        db.add(history_row)
        await db.flush()

    for item in normalized_items:
        ml_pred = pred_map[item["element_id"]]
        policy = evaluate_protection_policy(
            text=item["text"],
            domain=payload.domain,
            ml_prediction=ml_pred,
            user_context=user_ctx,
        )

        is_spoiler = bool(ml_pred.get("is_spoiler", False))
        action = policy["action"]
        if is_spoiler:
            spoiler_count += 1
        if action in ("blur", "hide"):
            blocked_count += 1

        matched_title = policy.get("matched_title")
        matched_content_id = title_to_content_id.get(matched_title.lower()) if matched_title else None

        event_id_str = None
        if history_row is not None:
            ev = DetectionEvent(
                history_id=history_row.id,
                user_id=user_id,
                text_fingerprint=item["fingerprint"],
                severity=ml_pred["severity"],
                category=ml_pred["category"],
                confidence=float(ml_pred["confidence"]),
                action_taken=action,
                reason=policy["reason"],
                matched_content_id=matched_content_id,
                matched_title=matched_title,
                matched_season=ml_pred.get("season_ref"),
                matched_episode=ml_pred.get("episode_ref"),
                detected_entities=ml_pred.get("entities", []),
            )
            db.add(ev)
            await db.flush()
            event_id_str = str(ev.id)

            if is_spoiler:
                db.add(
                    Spoiler(
                        user_id=user_id,
                        title=matched_title or item.get("context_title"),
                        content_snippet=item["text"][:500],
                        text_fingerprint=item["fingerprint"],
                        category=ml_pred["category"],
                        severity=ml_pred["severity"],
                        source_domain=payload.domain.lower()[:255],
                        is_blocked=action in ("blur", "hide"),
                    )
                )

        decisions.append(
            DetectionDecisionSchema(
                element_id=item["element_id"],
                fingerprint=item["fingerprint"],
                is_spoiler=is_spoiler,
                severity=ml_pred["severity"],
                category=ml_pred["category"],
                confidence=float(ml_pred["confidence"]),
                action=action,
                reason=policy["reason"],
                matched_title=matched_title,
                matched_season=ml_pred.get("season_ref"),
                matched_episode=ml_pred.get("episode_ref"),
                detected_entities=ml_pred.get("entities", []),
                mode=ml_pred.get("mode", mode),
                detection_event_id=event_id_str,
            )
        )
        capture_candidates.append(
            {
                "fingerprint": item["fingerprint"],
                "text": item["text"],
                "context_title": item.get("context_title"),
                "matched_title": matched_title,
                "is_spoiler": is_spoiler,
                "severity": ml_pred["severity"],
                "category": ml_pred["category"],
                "confidence": float(ml_pred["confidence"]),
                "language": ml_pred.get("language", "en"),
            }
        )

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    metrics_store.record_detection(latency_ms=latency_ms, spoilers=spoiler_count, blocked=blocked_count)

    if history_row is not None:
        history_row.spoiler_count = spoiler_count
        history_row.blocked_count = blocked_count
        history_row.latency_ms = latency_ms

    if analytics_opt_in:
        today = date.today()
        domain_clean = payload.domain.lower()
        stat = await db.scalar(
            select(AggregatedStatistic).where(
                AggregatedStatistic.user_id == user_id,
                AggregatedStatistic.stat_date == today,
                AggregatedStatistic.domain == domain_clean,
            )
        )
        if stat is None:
            stat = AggregatedStatistic(
                user_id=user_id,
                stat_date=today,
                domain=domain_clean,
                pages_protected=1,
                items_analyzed=len(normalized_items),
                spoilers_detected=spoiler_count,
                spoilers_blocked=blocked_count,
            )
            db.add(stat)
        else:
            stat.pages_protected += 1
            stat.items_analyzed += len(normalized_items)
            stat.spoilers_detected += spoiler_count
            stat.spoilers_blocked += blocked_count

        db.add(
            AnalyticsEvent(
                user_id=user_id,
                event_type="detection_batch",
                domain=domain_clean,
                event_metadata={
                    "items": len(normalized_items),
                    "spoilers": spoiler_count,
                    "blocked": blocked_count,
                },
            )
        )

    await db.commit()

    newly_captured: List[Dict[str, Any]] = []
    if analytics_opt_in and store_history and capture_candidates:
        newly_captured = await save_live_captured_samples(
            db=db,
            items=capture_candidates,
            domain=payload.domain,
            user_id=user_id,
        )

    settings = get_settings()
    if (
        background_tasks is not None
        and newly_captured
        and GeminiClient().is_configured
        and settings.GEMINI_AUTO_LABEL_ENABLED
    ):
        background_tasks.add_task(enrich_captured_samples_with_gemini, newly_captured)

    return BatchDetectionResponseSchema(
        request_id=request_id,
        model_version=model_version,
        mode=mode,  # type: ignore[arg-type]
        latency_ms=latency_ms,
        decisions=decisions,
    )


async def list_detection_history(
    db: AsyncSession,
    user_id: uuid.UUID,
    limit: int = 50,
) -> List[DetectionHistoryEntrySchema]:
    stmt = (
        select(DetectionEvent, DetectionHistory.domain)
        .join(DetectionHistory, DetectionEvent.history_id == DetectionHistory.id)
        .where(DetectionEvent.user_id == user_id)
        .order_by(DetectionEvent.created_at.desc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        DetectionHistoryEntrySchema(
            id=str(ev.id),
            domain=domain,
            severity=ev.severity,
            category=ev.category,
            confidence=ev.confidence,
            action_taken=ev.action_taken,
            reason=ev.reason,
            matched_title=ev.matched_title,
            created_at=ev.created_at,
        )
        for ev, domain in rows
    ]
