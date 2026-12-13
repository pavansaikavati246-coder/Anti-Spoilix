from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.profiles.privacy_service import erase_user_detection_and_analytics_data
from app.profiles.profile_service import get_full_profile, update_full_profile
from app.schemas.user import UserProfileResponse, UserProfileUpdateRequest

router = APIRouter(prefix="/users", tags=["Users & Privacy"])


@router.get("/me", response_model=UserProfileResponse)
async def read_me(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    return await get_full_profile(db, principal.user, principal.role.value)


@router.put("/me", response_model=UserProfileResponse)
async def update_me(
    payload: UserProfileUpdateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    return await update_full_profile(db, principal.user, principal.role.value, payload)


@router.delete("/me/data")
async def delete_my_data(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await erase_user_detection_and_analytics_data(db, principal.user_id)
