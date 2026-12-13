from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.catalog.watchlist_service import add_to_watchlist, list_watchlist, remove_from_watchlist
from app.schemas.catalog import WatchlistAddRequest, WatchlistItemSchema

router = APIRouter(prefix="/watchlist", tags=["Watchlist"])


@router.get("", response_model=List[WatchlistItemSchema])
async def get_watchlist(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[WatchlistItemSchema]:
    return await list_watchlist(db, principal.user_id)


@router.post("", response_model=WatchlistItemSchema, status_code=status.HTTP_201_CREATED)
async def post_watchlist(
    payload: WatchlistAddRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> WatchlistItemSchema:
    return await add_to_watchlist(db, principal.user_id, payload)


@router.delete("/{watchlist_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_watchlist(
    watchlist_id: str,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> None:
    await remove_from_watchlist(db, principal.user_id, watchlist_id)
