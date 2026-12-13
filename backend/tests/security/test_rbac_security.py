import pytest
from sqlalchemy import select

from app.core.permissions import Role
from app.database.models.identity import User, UserRole


@pytest.mark.asyncio
async def test_rbac_enforcement_across_roles(client, test_session_factory):
    # Unauthenticated request rejected
    unauth = await client.get("/api/v1/users/me")
    assert unauth.status_code == 401

    # Register normal user, admin, and super_admin
    u_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "normal@example.com", "password": "Password123!", "display_name": "Normal"},
    )
    a_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "admin@example.com", "password": "Password123!", "display_name": "Admin"},
    )
    sa_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "super@example.com", "password": "Password123!", "display_name": "Super"},
    )
    user_id = u_resp.json()["user"]["id"]
    user_token = u_resp.json()["tokens"]["access_token"]
    admin_token = a_resp.json()["tokens"]["access_token"]
    super_token = sa_resp.json()["tokens"]["access_token"]

    # Elevate admin and super_admin directly in test DB
    async with test_session_factory() as db:
        for email, target_role in [("admin@example.com", Role.ADMIN.value), ("super@example.com", Role.SUPER_ADMIN.value)]:
            u = await db.scalar(select(User).where(User.email == email))
            roles = (await db.scalars(select(UserRole).where(UserRole.user_id == u.id))).all()
            for r in roles:
                r.role = target_role
        await db.commit()

    # Normal user cannot access /admin/overview
    forb_user = await client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {user_token}"})
    assert forb_user.status_code == 403

    # Admin CAN access /admin/overview, CANNOT promote roles (super_admin only)
    ok_admin = await client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
    assert ok_admin.status_code == 200

    forb_admin = await client.patch(
        f"/api/v1/admin/users/{user_id}/role",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"role": "admin"},
    )
    assert forb_admin.status_code == 403

    # Super Admin CAN promote roles and audit log is created
    ok_super = await client.patch(
        f"/api/v1/admin/users/{user_id}/role",
        headers={"Authorization": f"Bearer {super_token}"},
        json={"role": "admin"},
    )
    assert ok_super.status_code == 200
    assert ok_super.json()["role"] == "admin"

    logs = await client.get("/api/v1/admin/audit-logs", headers={"Authorization": f"Bearer {super_token}"})
    assert logs.status_code == 200
    assert any(l["action"] == "USER_ROLE_UPDATED" for l in logs.json())
