import csv
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.database.connection import AsyncSessionLocal
from app.database.models.detection import SpoilerDatasetSample
from app.detection.fingerprint import compute_fingerprint
from app.integrations.gemini_client import ALLOWED_CATEGORIES, ALLOWED_LABELS, GeminiClient
from app.schemas.dataset import (
    DatasetExpandResponse,
    DatasetIngestRequest,
    DatasetSampleSchema,
    DatasetStatsResponse,
)

logger = logging.getLogger("anti_spoilix.dataset")

SEED_CSV_PATH = Path(__file__).resolve().parents[3] / "ai_engine" / "datasets" / "processed" / "spoilers_dataset.csv"


def _sample_to_schema(row: SpoilerDatasetSample) -> DatasetSampleSchema:
    return DatasetSampleSchema(
        id=str(row.id),
        text=row.text,
        label=row.label,
        severity=row.severity,
        category=row.category,
        language=row.language,
        content_title=row.content_title,
        source=row.source,
        confidence=row.confidence,
        verified=row.verified,
        gemini_rationale=row.gemini_rationale,
        domain=row.domain,
        created_at=row.created_at,
    )


async def _insert_ignore_duplicates(db: AsyncSession, rows: List[Dict[str, Any]]) -> int:
    if not rows:
        return 0
    dialect = db.bind.dialect.name if db.bind is not None else "postgresql"
    inserted = 0
    chunk_size = 250
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        if dialect == "postgresql":
            stmt = pg_insert(SpoilerDatasetSample).values(chunk).on_conflict_do_nothing(
                index_elements=["text_fingerprint"]
            )
            res = await db.execute(stmt)
            inserted += int(getattr(res, "rowcount", 0) or 0)
        elif dialect == "sqlite":
            stmt = sqlite_insert(SpoilerDatasetSample).values(chunk).on_conflict_do_nothing(
                index_elements=["text_fingerprint"]
            )
            res = await db.execute(stmt)
            inserted += int(getattr(res, "rowcount", 0) or 0)
        else:
            for r in chunk:
                exists = await db.scalar(
                    select(SpoilerDatasetSample.id).where(
                        SpoilerDatasetSample.text_fingerprint == r["text_fingerprint"]
                    )
                )
                if exists is None:
                    db.add(SpoilerDatasetSample(**r))
                    inserted += 1
    await db.commit()
    return inserted


async def ensure_seed_dataset_in_db(db: AsyncSession) -> int:
    """Bootstrap PostgreSQL dataset table from the base multilingual CSV once if empty."""
    existing = await db.scalar(select(func.count(SpoilerDatasetSample.id))) or 0
    if existing > 0 or not SEED_CSV_PATH.exists():
        return 0

    rows_to_insert: List[Dict[str, Any]] = []
    seen_fps = set()
    with SEED_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            text = (row.get("text") or "").strip()[:1000]
            label = (row.get("label") or "").strip()
            category = (row.get("category") or "none").strip()
            language = (row.get("language") or "en").strip()[:24] or "en"
            if len(text) < 8 or label not in ALLOWED_LABELS:
                continue
            if category not in ALLOWED_CATEGORIES:
                category = "none" if label == "non_spoiler" else "plot_twist"
            fp = compute_fingerprint(text)
            if fp in seen_fps:
                continue
            seen_fps.add(fp)
            rows_to_insert.append(
                {
                    "id": uuid.uuid4(),
                    "text": text,
                    "text_fingerprint": fp,
                    "label": label,
                    "severity": label,
                    "category": category,
                    "language": language,
                    "content_title": None,
                    "source": "seed_dataset",
                    "confidence": 1.0,
                    "verified": True,
                    "gemini_rationale": None,
                    "domain": None,
                    "created_by_user_id": None,
                }
            )
    return await _insert_ignore_duplicates(db, rows_to_insert)


async def save_live_captured_samples(
    db: AsyncSession,
    items: List[Dict[str, Any]],
    domain: str,
    user_id: Optional[uuid.UUID] = None,
) -> List[Dict[str, Any]]:
    """
    Synchronously persist newly seen spoilers and uncertain borderline texts into PostgreSQL
    with fingerprint deduplication. Returns the subset newly eligible for Gemini enrichment.
    """
    settings = get_settings()
    if not settings.DATASET_AUTO_CAPTURE_ENABLED or not items:
        return []

    candidates: List[Dict[str, Any]] = []
    for item in items:
        text = str(item.get("text") or "").strip()
        if len(text) < 12:
            continue
        is_spoiler = bool(item.get("is_spoiler", False))
        conf = float(item.get("confidence", 0.0))
        if not is_spoiler and not (0.38 <= conf <= 0.78):
            continue
        candidates.append(item)

    if not candidates:
        return []

    candidate_fps = [c["fingerprint"] for c in candidates]
    existing_fps = set(
        (
            await db.scalars(
                select(SpoilerDatasetSample.text_fingerprint).where(
                    SpoilerDatasetSample.text_fingerprint.in_(candidate_fps)
                )
            )
        ).all()
    )

    rows_to_insert: List[Dict[str, Any]] = []
    newly_captured: List[Dict[str, Any]] = []
    seen_batch = set()
    for item in candidates:
        fp = item["fingerprint"]
        if fp in existing_fps or fp in seen_batch:
            continue
        seen_batch.add(fp)

        text = str(item["text"]).strip()[:1000]
        label = str(item.get("severity") or "potential_spoiler")
        if label not in ALLOWED_LABELS:
            label = "potential_spoiler" if item.get("is_spoiler") else "non_spoiler"
        category = str(item.get("category") or "none")
        if category not in ALLOWED_CATEGORIES:
            category = "none" if label == "non_spoiler" else "plot_twist"
        language = str(item.get("language") or "en")[:24]
        title = item.get("matched_title") or item.get("context_title")
        conf = float(item.get("confidence", 0.75))

        rows_to_insert.append(
            {
                "id": uuid.uuid4(),
                "text": text,
                "text_fingerprint": fp,
                "label": label,
                "severity": label,
                "category": category,
                "language": language,
                "content_title": str(title)[:300] if title else None,
                "source": "live_detection",
                "confidence": conf,
                "verified": False,
                "gemini_rationale": None,
                "domain": domain.lower()[:255],
                "created_by_user_id": user_id,
            }
        )
        newly_captured.append(
            {
                "fingerprint": fp,
                "text": text,
                "context_title": str(title)[:300] if title else None,
            }
        )

    await _insert_ignore_duplicates(db, rows_to_insert)
    return newly_captured


async def enrich_captured_samples_with_gemini(candidates: List[Dict[str, Any]]) -> int:
    """Background task: verify newly stored samples with Gemini and mark them verified."""
    settings = get_settings()
    gemini = GeminiClient()
    if not candidates or not gemini.is_configured or not settings.GEMINI_AUTO_LABEL_ENABLED:
        return 0

    updated = 0
    try:
        async with AsyncSessionLocal() as db:
            for item in candidates[:3]:
                g_res = await gemini.classify_spoiler(
                    item["text"], context_title=item.get("context_title")
                )
                if g_res is None:
                    continue
                sample = await db.scalar(
                    select(SpoilerDatasetSample).where(
                        SpoilerDatasetSample.text_fingerprint == item["fingerprint"]
                    )
                )
                if sample is None:
                    continue
                sample.label = g_res["label"]
                sample.severity = g_res["severity"]
                sample.category = g_res["category"]
                sample.language = g_res["language"]
                sample.content_title = g_res["content_title"] or sample.content_title
                sample.confidence = g_res["confidence"]
                sample.gemini_rationale = g_res["rationale"]
                sample.source = "gemini_auto_label"
                sample.verified = True
                updated += 1
            if updated > 0:
                await db.commit()
    except Exception as exc:
        logger.warning("Gemini background enrichment failed: %s", exc)
    return updated


async def expand_dataset_with_gemini(
    db: AsyncSession,
    topic: str,
    languages: List[str],
    count: int,
    user_id: Optional[uuid.UUID] = None,
) -> DatasetExpandResponse:
    gemini = GeminiClient()
    if not gemini.is_configured:
        total = await db.scalar(select(func.count(SpoilerDatasetSample.id))) or 0
        return DatasetExpandResponse(
            inserted_count=0,
            skipped_duplicates=0,
            total_samples=int(total),
            used_gemini=False,
            samples=[],
        )

    generated = await gemini.generate_spoiler_samples(topic=topic, languages=languages, count=count)
    rows: List[Dict[str, Any]] = []
    seen = set()
    for item in generated:
        fp = compute_fingerprint(item["text"])
        if fp in seen:
            continue
        seen.add(fp)
        rows.append(
            {
                "id": uuid.uuid4(),
                "text": item["text"],
                "text_fingerprint": fp,
                "label": item["label"],
                "severity": item["severity"],
                "category": item["category"],
                "language": item["language"],
                "content_title": item["content_title"],
                "source": "gemini_generated",
                "confidence": item["confidence"],
                "verified": True,
                "gemini_rationale": item["rationale"],
                "domain": "gemini.google.com",
                "created_by_user_id": user_id,
            }
        )

    inserted = await _insert_ignore_duplicates(db, rows)
    skipped = max(0, len(rows) - inserted)
    total = await db.scalar(select(func.count(SpoilerDatasetSample.id))) or 0

    fps = [r["text_fingerprint"] for r in rows]
    saved_rows = (
        (
            await db.scalars(
                select(SpoilerDatasetSample)
                .where(SpoilerDatasetSample.text_fingerprint.in_(fps))
                .order_by(SpoilerDatasetSample.created_at.desc())
            )
        ).all()
        if fps
        else []
    )
    return DatasetExpandResponse(
        inserted_count=inserted,
        skipped_duplicates=skipped,
        total_samples=int(total),
        used_gemini=True,
        samples=[_sample_to_schema(r) for r in saved_rows],
    )


async def ingest_single_sample(
    db: AsyncSession,
    payload: DatasetIngestRequest,
    user_id: Optional[uuid.UUID] = None,
) -> DatasetSampleSchema:
    text = payload.text.strip()[:1000]
    fp = compute_fingerprint(text)

    existing = await db.scalar(
        select(SpoilerDatasetSample).where(SpoilerDatasetSample.text_fingerprint == fp)
    )
    if existing is not None:
        return _sample_to_schema(existing)

    label = payload.label if payload.label in ALLOWED_LABELS else "potential_spoiler"
    category = payload.category if payload.category in ALLOWED_CATEGORIES else ("none" if label == "non_spoiler" else "plot_twist")
    language = (payload.language or "en")[:24]
    title = payload.context_title
    confidence = 0.85
    source = "live_detection"
    verified = bool(payload.label in ALLOWED_LABELS)
    rationale = None

    gemini = GeminiClient()
    if payload.use_gemini and gemini.is_configured and not payload.label:
        g_res = await gemini.classify_spoiler(text, context_title=payload.context_title)
        if g_res is not None:
            label = g_res["label"]
            category = g_res["category"]
            language = g_res["language"]
            title = g_res["content_title"] or title
            confidence = g_res["confidence"]
            rationale = g_res["rationale"]
            source = "gemini_auto_label"
            verified = True

    row = SpoilerDatasetSample(
        text=text,
        text_fingerprint=fp,
        label=label,
        severity=label,
        category=category,
        language=language,
        content_title=title[:300] if title else None,
        source=source,
        confidence=confidence,
        verified=verified,
        gemini_rationale=rationale,
        domain=payload.domain.lower()[:255] if payload.domain else None,
        created_by_user_id=user_id,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _sample_to_schema(row)


async def sync_feedback_to_dataset(
    db: AsyncSession,
    fingerprint: str,
    feedback_type: str,
    notes: Optional[str] = None,
) -> None:
    sample = await db.scalar(
        select(SpoilerDatasetSample).where(SpoilerDatasetSample.text_fingerprint == fingerprint)
    )
    if sample is None:
        return
    if feedback_type == "false_positive":
        sample.label = "non_spoiler"
        sample.severity = "non_spoiler"
        sample.category = "none"
    elif feedback_type == "false_negative" and sample.label == "non_spoiler":
        sample.label = "potential_spoiler"
        sample.severity = "potential_spoiler"
        sample.category = "plot_twist"
    sample.source = "user_feedback"
    sample.verified = True
    if notes:
        sample.gemini_rationale = notes[:500]
    await db.commit()


async def get_dataset_stats(db: AsyncSession) -> DatasetStatsResponse:
    await ensure_seed_dataset_in_db(db)
    settings = get_settings()

    total = await db.scalar(select(func.count(SpoilerDatasetSample.id))) or 0
    verified = await db.scalar(
        select(func.count(SpoilerDatasetSample.id)).where(SpoilerDatasetSample.verified.is_(True))
    ) or 0

    src_rows = (
        await db.execute(
            select(SpoilerDatasetSample.source, func.count(SpoilerDatasetSample.id)).group_by(
                SpoilerDatasetSample.source
            )
        )
    ).all()
    by_source = {str(s): int(c) for s, c in src_rows}

    lbl_rows = (
        await db.execute(
            select(SpoilerDatasetSample.label, func.count(SpoilerDatasetSample.id)).group_by(
                SpoilerDatasetSample.label
            )
        )
    ).all()
    by_label = {str(l): int(c) for l, c in lbl_rows}

    lang_rows = (
        await db.execute(
            select(SpoilerDatasetSample.language, func.count(SpoilerDatasetSample.id)).group_by(
                SpoilerDatasetSample.language
            )
        )
    ).all()
    by_language = {str(lang): int(c) for lang, c in lang_rows}

    return DatasetStatsResponse(
        total_samples=int(total),
        verified_samples=int(verified),
        live_captured_samples=by_source.get("live_detection", 0) + by_source.get("gemini_auto_label", 0),
        gemini_samples=by_source.get("gemini_auto_label", 0) + by_source.get("gemini_generated", 0),
        by_source=by_source,
        by_label=by_label,
        by_language=by_language,
        gemini_configured=GeminiClient().is_configured,
        gemini_model=settings.GEMINI_MODEL,
        auto_capture_enabled=settings.DATASET_AUTO_CAPTURE_ENABLED,
    )


async def list_dataset_samples(
    db: AsyncSession,
    limit: int = 40,
    source: Optional[str] = None,
    language: Optional[str] = None,
    label: Optional[str] = None,
) -> List[DatasetSampleSchema]:
    await ensure_seed_dataset_in_db(db)
    stmt = select(SpoilerDatasetSample).order_by(SpoilerDatasetSample.created_at.desc()).limit(limit)
    if source:
        stmt = stmt.where(SpoilerDatasetSample.source == source)
    if language:
        stmt = stmt.where(SpoilerDatasetSample.language == language)
    if label:
        stmt = stmt.where(SpoilerDatasetSample.label == label)
    rows = (await db.scalars(stmt)).all()
    return [_sample_to_schema(r) for r in rows]
