from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.catalog.watchlist_service import get_progress, update_progress
from app.schemas.catalog import ProgressUpdateRequest, WatchlistItemSchema

router = APIRouter(prefix="/progress", tags=["Progress"])


@router.get("/{content_id}", response_model=WatchlistItemSchema)
async def read_progress(
    content_id: str,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> WatchlistItemSchema:
    return await get_progress(db, principal.user_id, content_id)


@router.put("/{content_id}", response_model=WatchlistItemSchema)
async def put_progress(
    content_id: str,
    payload: ProgressUpdateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> WatchlistItemSchema:
    return await update_progress(db, principal.user_id, content_id, payload)
