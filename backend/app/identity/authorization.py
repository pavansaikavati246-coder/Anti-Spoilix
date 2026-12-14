import hashlib
import time
from typing import Dict, Optional, Tuple
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.permissions import ROLE_HIERARCHY, Role
from app.core.security import decode_access_token
from app.database.connection import get_db
from app.database.models.identity import User, UserRole
from app.database.models.profiles import PrivacyConsent, UserPreference, UserProfile
from app.database.models.protection import ProtectionRule

bearer_scheme = HTTPBearer(auto_error=False)

# Short-lived in-memory cache for verified Supabase access tokens: token_sha256 -> (expires_at_epoch, user_dict)
_SUPABASE_TOKEN_CACHE: Dict[str, Tuple[float, dict]] = {}


class AuthenticatedPrincipal:
    def __init__(self, user: User, role: Role):
        self.user = user
        self.role = role

    @property
    def user_id(self) -> uuid.UUID:
        return self.user.id


async def _verify_supabase_token(token: str) -> Optional[dict]:
    settings = get_settings()
    supabase_url = settings.SUPABASE_URL.strip().rstrip("/")
    api_key = (settings.SUPABASE_ANON_KEY or settings.SUPABASE_PUBLISHABLE_KEY).strip()
    if not supabase_url or not api_key:
        return None

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = time.time()
    cached = _SUPABASE_TOKEN_CACHE.get(token_hash)
    if cached and cached[0] > now:
        return cached[1]

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"{supabase_url}/auth/v1/user",
                headers={"apikey": api_key, "Authorization": f"Bearer {token}"},
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
            if not isinstance(data, dict) or not data.get("id"):
                return None
            _SUPABASE_TOKEN_CACHE[token_hash] = (now + 60.0, data)
            return data
    except Exception:
        return None


async def _ensure_user_from_supabase(db: AsyncSession, supa_user: dict) -> User:
    uid = uuid.UUID(str(supa_user["id"]))
    email = str(supa_user.get("email") or "").strip().lower()
    existing = await db.scalar(select(User).where(User.id == uid))
    if existing is not None:
        return existing

    # Handle case where an existing public.users record shares email before Supabase Auth sync
    if email:
        by_email = await db.scalar(select(User).where(User.email == email))
        if by_email is not None:
            return by_email

    meta = supa_user.get("user_metadata") or {}
    display_name = str(meta.get("display_name") or (email.split("@")[0] if email else "User"))[:120]
    user = User(
        id=uid,
        email=email or f"{uid}@users.anti-spoilix.local",
        password_hash="!supabase_auth!",
        display_name=display_name,
        is_active=True,
        is_verified=bool(supa_user.get("email_confirmed_at")),
    )
    db.add(user)
    await db.flush()
    db.add(UserRole(user_id=uid, role=Role.USER.value))
    db.add(UserProfile(user_id=uid))
    db.add(UserPreference(user_id=uid))
    db.add(PrivacyConsent(user_id=uid, analytics_opt_in=True, store_minimal_history=True))
    db.add(ProtectionRule(user_id=uid))
    await db.commit()
    await db.refresh(user)
    return user


async def get_current_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> AuthenticatedPrincipal:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    token = credentials.credentials
    user: Optional[User] = None
    try:
        payload = decode_access_token(token)
        user_id = uuid.UUID(str(payload["sub"]))
        user = await db.scalar(select(User).where(User.id == user_id))
    except (ValueError, KeyError):
        supa_user = await _verify_supabase_token(token)
        if supa_user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token.",
            )
        user = await _ensure_user_from_supabase(db, supa_user)

    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
        )

    roles = (await db.scalars(select(UserRole).where(UserRole.user_id == user.id))).all()
    role_values = [Role(r.role) for r in roles if r.role in {e.value for e in Role}]
    highest = max(role_values, key=lambda r: ROLE_HIERARCHY[r]) if role_values else Role.USER
    return AuthenticatedPrincipal(user=user, role=highest)
