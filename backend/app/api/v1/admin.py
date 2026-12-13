import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.aggregation import get_system_aggregates
from app.api.dependencies import AuthenticatedPrincipal, get_db, require_admin, require_super_admin
from app.core.config import get_settings
from app.core.permissions import Role
from app.database.models.audit import AuditLog, SystemSetting
from app.database.models.identity import User, UserRole
from app.feedback.feedback_service import list_all_feedback, review_feedback
from app.monitoring.alerts import evaluate_alerts
from app.monitoring.health import check_system_health
from app.schemas.feedback import FeedbackResponseSchema, FeedbackReviewRequest

router = APIRouter(prefix="/admin", tags=["Admin"])


class RoleUpdateRequest(BaseModel):
    role: Role


class ActiveStatusRequest(BaseModel):
    is_active: bool


@router.get("/overview")
async def admin_overview(
    _: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    aggregates = await get_system_aggregates(db)
    health = await check_system_health(db)
    return {**aggregates, "health": health, "alerts": evaluate_alerts(health)}


@router.get("/health")
async def admin_health(
    _: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    health = await check_system_health(db)
    return {**health, "alerts": evaluate_alerts(health)}


@router.get("/users")
async def admin_list_users(
    _: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> List[dict]:
    users = (await db.scalars(select(User).order_by(User.created_at.desc()).limit(200))).all()
    results = []
    for u in users:
        roles = (await db.scalars(select(UserRole).where(UserRole.user_id == u.id))).all()
        results.append(
            {
                "id": str(u.id),
                "email": u.email,
                "display_name": u.display_name,
                "is_active": u.is_active,
                "roles": [r.role for r in roles],
                "created_at": u.created_at.isoformat(),
            }
        )
    return results


@router.patch("/users/{user_id}/role")
async def admin_update_role(
    user_id: str,
    payload: RoleUpdateRequest,
    principal: AuthenticatedPrincipal = Depends(require_super_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    try:
        uid = uuid.UUID(user_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid user_id") from exc

    user = await db.scalar(select(User).where(User.id == uid))
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    existing_roles = (await db.scalars(select(UserRole).where(UserRole.user_id == uid))).all()
    for r in existing_roles:
        await db.delete(r)
    await db.flush()
    db.add(UserRole(user_id=uid, role=payload.role.value, granted_by=principal.user_id))
    db.add(
        AuditLog(
            actor_user_id=principal.user_id,
            action="USER_ROLE_UPDATED",
            resource_type="user",
            resource_id=user_id,
            details={"new_role": payload.role.value},
        )
    )
    await db.commit()
    return {"user_id": user_id, "role": payload.role.value}


@router.patch("/users/{user_id}/status")
async def admin_update_status(
    user_id: str,
    payload: ActiveStatusRequest,
    principal: AuthenticatedPrincipal = Depends(require_super_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    try:
        uid = uuid.UUID(user_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid user_id") from exc

    user = await db.scalar(select(User).where(User.id == uid))
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    user.is_active = payload.is_active
    db.add(
        AuditLog(
            actor_user_id=principal.user_id,
            action="USER_STATUS_UPDATED",
            resource_type="user",
            resource_id=user_id,
            details={"is_active": payload.is_active},
        )
    )
    await db.commit()
    return {"user_id": user_id, "is_active": payload.is_active}


@router.get("/feedback", response_model=List[FeedbackResponseSchema])
async def admin_feedback_list(
    _: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> List[FeedbackResponseSchema]:
    return await list_all_feedback(db)


@router.patch("/feedback/{feedback_id}", response_model=FeedbackResponseSchema)
async def admin_feedback_review(
    feedback_id: str,
    payload: FeedbackReviewRequest,
    principal: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> FeedbackResponseSchema:
    return await review_feedback(db, feedback_id, principal.user_id, payload.review_status)


@router.get("/audit-logs")
async def admin_audit_logs(
    _: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> List[dict]:
    rows = (await db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(200))).all()
    return [
        {
            "id": str(r.id),
            "actor_user_id": str(r.actor_user_id) if r.actor_user_id else None,
            "action": r.action,
            "resource_type": r.resource_type,
            "resource_id": r.resource_id,
            "details": r.details,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


class SystemSettingsUpdateRequest(BaseModel):
    rate_limit_rpm: int
    detection_cache_ttl_seconds: int
    default_sensitivity: str
    live_metadata_enabled: bool


@router.get("/settings")
async def admin_get_settings(
    _: AuthenticatedPrincipal = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    cfg = get_settings()
    stored = await db.scalar(select(SystemSetting).where(SystemSetting.key == "runtime_policy"))
    val = stored.value if stored else {}
    return {
        "app_env": cfg.APP_ENV,
        "tmdb_configured": bool(cfg.TMDB_API_KEY.strip()),
        "redis_enabled": cfg.REDIS_ENABLED,
        "rate_limit_rpm": int(val.get("rate_limit_rpm", cfg.RATE_LIMIT_REQUESTS_PER_MINUTE)),
        "detection_cache_ttl_seconds": int(
            val.get("detection_cache_ttl_seconds", cfg.DETECTION_CACHE_TTL_SECONDS)
        ),
        "default_sensitivity": str(val.get("default_sensitivity", "medium")),
        "live_metadata_enabled": bool(val.get("live_metadata_enabled", True)),
    }


@router.put("/settings")
async def admin_update_settings(
    payload: SystemSettingsUpdateRequest,
    principal: AuthenticatedPrincipal = Depends(require_super_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stored = await db.scalar(select(SystemSetting).where(SystemSetting.key == "runtime_policy"))
    new_val = payload.model_dump()
    if stored is None:
        stored = SystemSetting(key="runtime_policy", value=new_val, updated_by=principal.user_id)
        db.add(stored)
    else:
        stored.value = new_val
        stored.updated_by = principal.user_id

    db.add(
        AuditLog(
            actor_user_id=principal.user_id,
            action="SYSTEM_SETTINGS_UPDATED",
            resource_type="system_settings",
            resource_id="runtime_policy",
            details=new_val,
        )
    )
    await db.commit()
    return await admin_get_settings(principal, db)
