from typing import Any, Dict
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.gemini_client import GeminiClient
from app.integrations.inference_client import InferenceClient
from app.integrations.metadata_provider import TMDBClient
from app.monitoring.metrics import metrics_store


async def check_system_health(db: AsyncSession) -> Dict[str, Any]:
    db_ok = False
    try:
        await db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    inference = await InferenceClient().health()
    tmdb_configured = TMDBClient().is_configured
    gemini_configured = GeminiClient().is_configured

    return {
        "api": "healthy",
        "database": "healthy" if db_ok else "unhealthy",
        "inference": inference,
        "tmdb_configured": tmdb_configured,
        "gemini_configured": gemini_configured,
        "metrics": metrics_store.snapshot(),
    }
