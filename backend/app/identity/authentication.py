from datetime import datetime, timedelta, timezone
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.permissions import Role
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.database.models.identity import User, UserRole, UserSession
from app.database.models.profiles import PrivacyConsent, UserPreference, UserProfile
from app.database.models.protection import ProtectionRule


def _highest_role(roles: list[UserRole]) -> str:
    if not roles:
        return Role.USER.value
    order = {Role.USER.value: 1, Role.ADMIN.value: 2, Role.SUPER_ADMIN.value: 3}
    return max((r.role for r in roles), key=lambda r: order.get(r, 0))


async def register_user(
    db: AsyncSession,
    email: str,
    password: str,
    display_name: str,
    analytics_opt_in: bool = True,
    role: str = Role.USER.value,
) -> tuple[User, str, str, str, int]:
    normalized_email = email.strip().lower()
    existing = await db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(password),
        display_name=display_name.strip(),
        is_active=True,
        is_verified=False,
    )
    db.add(user)
    await db.flush()

    db.add(UserRole(user_id=user.id, role=role))
    db.add(UserProfile(user_id=user.id))
    db.add(UserPreference(user_id=user.id))
    db.add(PrivacyConsent(user_id=user.id, analytics_opt_in=analytics_opt_in, store_minimal_history=True))
    db.add(ProtectionRule(user_id=user.id))

    refresh_raw = generate_refresh_token()
    settings = get_settings()
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token_hash=hash_token(refresh_raw),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    await db.commit()
    await db.refresh(user)

    access_token, expires_in = create_access_token(subject=str(user.id), role=role)
    return user, role, access_token, refresh_raw, expires_in


async def authenticate_user(
    db: AsyncSession,
    email: str,
    password: str,
) -> tuple[User, str, str, str, int]:
    normalized_email = email.strip().lower()
    user = await db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    roles = (await db.scalars(select(UserRole).where(UserRole.user_id == user.id))).all()
    role = _highest_role(list(roles))

    user.last_login_at = datetime.now(timezone.utc)
    refresh_raw = generate_refresh_token()
    settings = get_settings()
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token_hash=hash_token(refresh_raw),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    await db.commit()
    await db.refresh(user)

    access_token, expires_in = create_access_token(subject=str(user.id), role=role)
    return user, role, access_token, refresh_raw, expires_in


async def revoke_user_sessions(db: AsyncSession, user_id: uuid.UUID) -> None:
    sessions = (
        await db.scalars(
            select(UserSession).where(UserSession.user_id == user_id, UserSession.is_revoked.is_(False))
        )
    ).all()
    for sess in sessions:
        sess.is_revoked = True
    await db.commit()
