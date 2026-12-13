from typing import List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.catalog.catalog_service import get_catalog_details, get_dynamic_suggestions, search_catalog
from app.schemas.catalog import CatalogItemSchema

router = APIRouter(prefix="/catalog", tags=["Catalog"])


@router.get("/suggestions")
async def suggestions(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await get_dynamic_suggestions(db=db, user_id=principal.user_id)


@router.get("/search", response_model=List[CatalogItemSchema])
async def search(
    q: str = Query(default="", max_length=200),
    media_type: str = Query(default="all", pattern="^(all|movie|tv|anime|book)$"),
    _: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[CatalogItemSchema]:
    return await search_catalog(db=db, query=q, media_type=media_type)


@router.get("/{content_id}", response_model=CatalogItemSchema)
async def details(
    content_id: str,
    _: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> CatalogItemSchema:
    return await get_catalog_details(db=db, content_id=content_id)
