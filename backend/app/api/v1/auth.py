from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.core.rate_limiter import enforce_rate_limit
from app.identity.authentication import authenticate_user, register_user, revoke_user_sessions
from app.schemas.auth import AuthResponseSchema, AuthTokensSchema, LoginRequest, RegisterRequest, UserSummarySchema

router = APIRouter(prefix="/auth", tags=["Authentication"], dependencies=[Depends(enforce_rate_limit)])


@router.post("/register", response_model=AuthResponseSchema, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> AuthResponseSchema:
    user, role, access_token, refresh_token, expires_in = await register_user(
        db=db,
        email=payload.email,
        password=payload.password,
        display_name=payload.display_name,
        analytics_opt_in=payload.analytics_opt_in,
    )
    return AuthResponseSchema(
        user=UserSummarySchema(
            id=str(user.id),
            email=user.email,
            display_name=user.display_name,
            role=role,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
        tokens=AuthTokensSchema(
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=expires_in,
        ),
    )


@router.post("/login", response_model=AuthResponseSchema)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> AuthResponseSchema:
    user, role, access_token, refresh_token, expires_in = await authenticate_user(
        db=db,
        email=payload.email,
        password=payload.password,
    )
    return AuthResponseSchema(
        user=UserSummarySchema(
            id=str(user.id),
            email=user.email,
            display_name=user.display_name,
            role=role,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
        tokens=AuthTokensSchema(
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=expires_in,
        ),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> None:
    await revoke_user_sessions(db, principal.user_id)
