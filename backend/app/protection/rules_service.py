import uuid
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.protection import CustomKeyword, ProtectedWebsite, ProtectionRule
from app.schemas.protection import CustomKeywordSchema, ProtectionRulesSchema, WebsiteRuleSchema


async def get_protection_rules(db: AsyncSession, user_id: uuid.UUID) -> ProtectionRulesSchema:
    rule = await db.scalar(select(ProtectionRule).where(ProtectionRule.user_id == user_id))
    if rule is None:
        rule = ProtectionRule(user_id=user_id)
        db.add(rule)
        await db.commit()
        await db.refresh(rule)

    keywords = (await db.scalars(select(CustomKeyword).where(CustomKeyword.user_id == user_id))).all()
    websites = (await db.scalars(select(ProtectedWebsite).where(ProtectedWebsite.user_id == user_id))).all()

    return ProtectionRulesSchema(
        enabled=rule.enabled,
        sensitivity=rule.sensitivity,  # type: ignore[arg-type]
        auto_blur=rule.auto_blur,
        blur_intensity_px=rule.blur_intensity_px,
        protect_untracked_spoilers=rule.protect_untracked_spoilers,
        strict_rewatch_mode=rule.strict_rewatch_mode,
        use_local_fallback=rule.use_local_fallback,
        custom_keywords=[CustomKeywordSchema(keyword=k.keyword, is_regex=k.is_regex) for k in keywords],
        protected_websites=[WebsiteRuleSchema(domain=w.domain, mode=w.mode) for w in websites],  # type: ignore[arg-type]
    )


async def update_protection_rules(
    db: AsyncSession,
    user_id: uuid.UUID,
    payload: ProtectionRulesSchema,
) -> ProtectionRulesSchema:
    rule = await db.scalar(select(ProtectionRule).where(ProtectionRule.user_id == user_id))
    if rule is None:
        rule = ProtectionRule(user_id=user_id)
        db.add(rule)

    rule.enabled = payload.enabled
    rule.sensitivity = payload.sensitivity
    rule.auto_blur = payload.auto_blur
    rule.blur_intensity_px = payload.blur_intensity_px
    rule.protect_untracked_spoilers = payload.protect_untracked_spoilers
    rule.strict_rewatch_mode = payload.strict_rewatch_mode
    rule.use_local_fallback = payload.use_local_fallback

    await db.execute(delete(CustomKeyword).where(CustomKeyword.user_id == user_id))
    seen_kw: set[str] = set()
    for kw in payload.custom_keywords:
        clean_kw = kw.keyword.strip()
        if clean_kw and clean_kw.lower() not in seen_kw:
            seen_kw.add(clean_kw.lower())
            db.add(CustomKeyword(user_id=user_id, keyword=clean_kw, is_regex=kw.is_regex))

    await db.execute(delete(ProtectedWebsite).where(ProtectedWebsite.user_id == user_id))
    seen_dom: set[str] = set()
    for site in payload.protected_websites:
        clean_dom = site.domain.strip().lower()
        if clean_dom and clean_dom not in seen_dom:
            seen_dom.add(clean_dom)
            db.add(ProtectedWebsite(user_id=user_id, domain=clean_dom, mode=site.mode))

    await db.commit()
    return await get_protection_rules(db, user_id)
