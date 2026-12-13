from typing import List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.statistics import get_user_daily, get_user_overview, get_user_websites
from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.schemas.analytics import (
    AnalyticsOverviewSchema,
    DailyAnalyticsPointSchema,
    WebsiteAnalyticsPointSchema,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/overview", response_model=AnalyticsOverviewSchema)
async def overview(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsOverviewSchema:
    return await get_user_overview(db, principal.user_id)


@router.get("/daily", response_model=List[DailyAnalyticsPointSchema])
async def daily(
    days: int = Query(default=14, ge=1, le=90),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[DailyAnalyticsPointSchema]:
    return await get_user_daily(db, principal.user_id, days=days)


@router.get("/websites", response_model=List[WebsiteAnalyticsPointSchema])
async def websites(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[WebsiteAnalyticsPointSchema]:
    return await get_user_websites(db, principal.user_id)
