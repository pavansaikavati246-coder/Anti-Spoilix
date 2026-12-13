from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
import uuid

from app.core.permissions import ROLE_HIERARCHY, Role
from app.core.security import decode_access_token
from app.database.connection import get_db
from app.database.models.identity import User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


class AuthenticatedPrincipal:
    def __init__(self, user: User, role: Role):
        self.user = user
        self.role = role

    @property
    def user_id(self) -> uuid.UUID:
        return self.user.id


async def get_current_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> AuthenticatedPrincipal:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = uuid.UUID(str(payload["sub"]))
    except (ValueError, KeyError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
        ) from exc

    user = await db.scalar(select(User).where(User.id == user_id))
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
        )

    roles = (await db.scalars(select(UserRole).where(UserRole.user_id == user.id))).all()
    role_values = [Role(r.role) for r in roles if r.role in {e.value for e in Role}]
    highest = max(role_values, key=lambda r: ROLE_HIERARCHY[r]) if role_values else Role.USER
    return AuthenticatedPrincipal(user=user, role=highest)
