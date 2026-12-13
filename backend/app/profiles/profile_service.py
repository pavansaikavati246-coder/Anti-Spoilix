from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.identity import User
from app.database.models.profiles import PrivacyConsent, UserPreference, UserProfile
from app.schemas.user import UserProfileResponse, UserProfileUpdateRequest


async def get_full_profile(db: AsyncSession, user: User, role: str) -> UserProfileResponse:
    profile = await db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = await db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    consent = await db.scalar(select(PrivacyConsent).where(PrivacyConsent.user_id == user.id))

    return UserProfileResponse(
        id=str(user.id),
        email=user.email,
        display_name=user.display_name,
        role=role,
        bio=profile.bio if profile else None,
        preferred_language=profile.preferred_language if profile else "en",
        timezone=profile.timezone if profile else "UTC",
        theme=prefs.theme if prefs else "dark",
        blur_intensity_px=prefs.blur_intensity_px if prefs else 12,
        show_warning_badge=prefs.show_warning_badge if prefs else True,
        analytics_opt_in=consent.analytics_opt_in if consent else True,
        store_minimal_history=consent.store_minimal_history if consent else True,
        consent_version=consent.consent_version if consent else "1.0",
        created_at=user.created_at,
    )


async def update_full_profile(
    db: AsyncSession,
    user: User,
    role: str,
    payload: UserProfileUpdateRequest,
) -> UserProfileResponse:
    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()

    profile = await db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    if profile is None:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
    if payload.bio is not None:
        profile.bio = payload.bio
    if payload.preferred_language is not None:
        profile.preferred_language = payload.preferred_language
    if payload.timezone is not None:
        profile.timezone = payload.timezone

    prefs = await db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if prefs is None:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
    if payload.blur_intensity_px is not None:
        prefs.blur_intensity_px = payload.blur_intensity_px
    if payload.show_warning_badge is not None:
        prefs.show_warning_badge = payload.show_warning_badge

    consent = await db.scalar(select(PrivacyConsent).where(PrivacyConsent.user_id == user.id))
    if consent is None:
        consent = PrivacyConsent(user_id=user.id)
        db.add(consent)
    if payload.analytics_opt_in is not None:
        consent.analytics_opt_in = payload.analytics_opt_in
    if payload.store_minimal_history is not None:
        consent.store_minimal_history = payload.store_minimal_history

    await db.commit()
    await db.refresh(user)
    return await get_full_profile(db, user, role)
