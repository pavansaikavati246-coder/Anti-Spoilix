from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.protection.rules_service import get_protection_rules, update_protection_rules
from app.schemas.protection import ProtectionRulesSchema

router = APIRouter(prefix="/protection", tags=["Protection Rules"])


@router.get("/rules", response_model=ProtectionRulesSchema)
async def read_rules(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> ProtectionRulesSchema:
    return await get_protection_rules(db, principal.user_id)


@router.put("/rules", response_model=ProtectionRulesSchema)
async def put_rules(
    payload: ProtectionRulesSchema,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> ProtectionRulesSchema:
    return await update_protection_rules(db, principal.user_id, payload)
