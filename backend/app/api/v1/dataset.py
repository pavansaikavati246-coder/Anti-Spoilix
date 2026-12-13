from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.core.rate_limiter import enforce_rate_limit
from app.dataset.dataset_service import (
    expand_dataset_with_gemini,
    get_dataset_stats,
    ingest_single_sample,
    list_dataset_samples,
)
from app.schemas.dataset import (
    DatasetExpandRequest,
    DatasetExpandResponse,
    DatasetIngestRequest,
    DatasetSampleSchema,
    DatasetStatsResponse,
)

router = APIRouter(prefix="/dataset", tags=["Dataset"], dependencies=[Depends(enforce_rate_limit)])


@router.get("/stats", response_model=DatasetStatsResponse)
async def dataset_stats(
    db: AsyncSession = Depends(get_db),
) -> DatasetStatsResponse:
    return await get_dataset_stats(db)


@router.get("/samples", response_model=List[DatasetSampleSchema])
async def dataset_samples(
    limit: int = Query(default=40, ge=1, le=200),
    source: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
    label: Optional[str] = Query(default=None),
    _: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[DatasetSampleSchema]:
    return await list_dataset_samples(db=db, limit=limit, source=source, language=language, label=label)


@router.post("/expand", response_model=DatasetExpandResponse)
async def expand_dataset(
    payload: DatasetExpandRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> DatasetExpandResponse:
    return await expand_dataset_with_gemini(
        db=db,
        topic=payload.topic,
        languages=payload.languages,
        count=payload.count,
        user_id=principal.user_id,
    )


@router.post("/ingest", response_model=DatasetSampleSchema, status_code=status.HTTP_201_CREATED)
async def ingest_dataset_sample(
    payload: DatasetIngestRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> DatasetSampleSchema:
    return await ingest_single_sample(db=db, payload=payload, user_id=principal.user_id)
