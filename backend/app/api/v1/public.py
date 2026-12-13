from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.aggregation import get_system_aggregates
from app.api.dependencies import get_db
from app.catalog.metadata_service import ensure_seed_catalog
from app.database.models.catalog import ContentCatalog
from app.database.models.detection import SpoilerDatasetSample
from app.dataset.dataset_service import ensure_seed_dataset_in_db
from app.integrations.gemini_client import GeminiClient
from app.integrations.inference_client import InferenceClient

router = APIRouter(prefix="/public", tags=["Public"])


@router.get("/stats")
async def public_stats(db: AsyncSession = Depends(get_db)) -> dict:
    await ensure_seed_catalog(db)
    await ensure_seed_dataset_in_db(db)
    agg = await get_system_aggregates(db)
    catalog_count = await db.scalar(select(func.count(ContentCatalog.id))) or 0
    dataset_count = await db.scalar(select(func.count(SpoilerDatasetSample.id))) or 0
    model_info = await InferenceClient().model_info()
    test_eval = model_info.get("test_evaluation") if isinstance(model_info, dict) else None

    return {
        "catalog_titles": int(catalog_count),
        "dataset_samples": int(dataset_count),
        "gemini_configured": GeminiClient().is_configured,
        "total_items_analyzed": agg["total_items_analyzed"],
        "total_spoilers_blocked": agg["total_spoilers_blocked"],
        "model_version": model_info.get("model_version") if isinstance(model_info, dict) else None,
        "model_algorithm": model_info.get("selected_algorithm") if isinstance(model_info, dict) else None,
        "test_accuracy": test_eval.get("accuracy") if isinstance(test_eval, dict) else None,
        "test_f1": test_eval.get("f1_score") if isinstance(test_eval, dict) else None,
    }
