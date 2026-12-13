from typing import Any, Dict
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.catalog import ContentCatalog
from app.database.models.profiles import PrivacyConsent
from app.database.models.protection import CustomKeyword, ProtectedWebsite, ProtectionRule
from app.database.models.watchlist import UserContentProgress, UserWatchlist


async def build_user_protection_context(db: AsyncSession, user_id: uuid.UUID) -> Dict[str, Any]:
    rule = await db.scalar(select(ProtectionRule).where(ProtectionRule.user_id == user_id))
    consent = await db.scalar(select(PrivacyConsent).where(PrivacyConsent.user_id == user_id))
    keywords = (await db.scalars(select(CustomKeyword).where(CustomKeyword.user_id == user_id))).all()
    websites = (await db.scalars(select(ProtectedWebsite).where(ProtectedWebsite.user_id == user_id))).all()

    stmt = (
        select(UserWatchlist, ContentCatalog, UserContentProgress)
        .join(ContentCatalog, UserWatchlist.content_id == ContentCatalog.id)
        .outerjoin(
            UserContentProgress,
            (UserContentProgress.user_id == UserWatchlist.user_id)
            & (UserContentProgress.content_id == UserWatchlist.content_id),
        )
        .where(UserWatchlist.user_id == user_id)
    )
    rows = (await db.execute(stmt)).all()

    watchlist = []
    for wl, content, prog in rows:
        watchlist.append(
            {
                "content_id": str(content.id),
                "title": content.title,
                "keywords": list(content.keywords or []),
                "status": wl.status,
                "current_season": prog.current_season if prog else 1,
                "current_episode": prog.current_episode if prog else 0,
                "is_completed": prog.is_completed if prog else (wl.status == "completed"),
            }
        )

    return {
        "rules": {
            "enabled": rule.enabled if rule else True,
            "sensitivity": rule.sensitivity if rule else "medium",
            "auto_blur": rule.auto_blur if rule else True,
            "protect_untracked_spoilers": rule.protect_untracked_spoilers if rule else True,
            "strict_rewatch_mode": rule.strict_rewatch_mode if rule else False,
        },
        "consent": {
            "analytics_opt_in": consent.analytics_opt_in if consent else True,
            "store_minimal_history": consent.store_minimal_history if consent else True,
        },
        "custom_keywords": [{"keyword": k.keyword, "is_regex": k.is_regex} for k in keywords],
        "protected_websites": [{"domain": w.domain, "mode": w.mode} for w in websites],
        "watchlist": watchlist,
    }
