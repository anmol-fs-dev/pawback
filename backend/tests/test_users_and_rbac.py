from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.user import User, UserRole


def _create_user(db: Session, email: str, role: UserRole, password: str = "RolePass123") -> User:
    user = User(
        full_name=f"Test {role.value}",
        email=email,
        phone="+919876543210",
        password_hash=hash_password(password),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, email: str, password: str = "RolePass123") -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_rbac_admin_and_support_permissions(client: TestClient, db_session: Session):
    owner = _create_user(db_session, "owner-rbac@example.com", UserRole.OWNER)
    support = _create_user(db_session, "support-rbac@example.com", UserRole.SUPPORT)
    admin = _create_user(db_session, "admin-rbac@example.com", UserRole.ADMIN)

    owner_token = _login(client, owner.email)
    support_token = _login(client, support.email)
    admin_token = _login(client, admin.email)

    # OWNER cannot access admin routes
    assert (
        client.get(
            "/api/v1/admin/users", headers={"Authorization": f"Bearer {owner_token}"}
        ).status_code
        == 403
    )

    # SUPPORT can list users, cannot suspend users
    sup_list = client.get(
        "/api/v1/admin/users", headers={"Authorization": f"Bearer {support_token}"}
    )
    assert sup_list.status_code == 200
    assert sup_list.json()["total"] == 3

    sup_patch = client.patch(
        f"/api/v1/admin/users/{owner.id}/status",
        json={"is_active": False, "reason": "test"},
        headers={"Authorization": f"Bearer {support_token}"},
    )
    assert sup_patch.status_code == 403

    # ADMIN cannot suspend self
    self_suspend = client.patch(
        f"/api/v1/admin/users/{admin.id}/status",
        json={"is_active": False, "reason": "oops"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert self_suspend.status_code == 403

    # ADMIN can suspend owner, blocking subsequent API access
    adm_patch = client.patch(
        f"/api/v1/admin/users/{owner.id}/status",
        json={"is_active": False, "reason": "Abuse investigation"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert adm_patch.status_code == 200
    assert adm_patch.json()["is_active"] is False

    blocked_me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {owner_token}"})
    assert blocked_me.status_code == 403


def test_profile_update_resets_verification_on_contact_change(
    client: TestClient, db_session: Session
):
    user = _create_user(db_session, "profile@example.com", UserRole.OWNER)
    token = _login(client, user.email)

    resp = client.put(
        "/api/v1/users/me",
        json={
            "full_name": "Updated Name",
            "email": "new-profile@example.com",
            "phone": "9811122233",
            "preferred_contact_method": "WHATSAPP",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["full_name"] == "Updated Name"
    assert body["email"] == "new-profile@example.com"
    assert body["email_verified"] is False
    assert body["phone"] == "+919811122233"
    assert body["preferred_contact_method"] == "WHATSAPP"


def test_user_read_serializes_anonymized_and_reserved_emails():
    from datetime import UTC, datetime
    from uuid import uuid4

    from app.models.user import PreferredContactMethod
    from app.schemas.user import AdminUserDetail

    detail = AdminUserDetail(
        id=uuid4(),
        full_name="Deleted User",
        email="deleted-00000000@anonymized.invalid",
        phone="+0000000000",
        role=UserRole.OWNER,
        email_verified=False,
        phone_verified=False,
        is_active=False,
        preferred_contact_method=PreferredContactMethod.EMAIL,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
        failed_login_attempts=0,
    )
    assert detail.email == "deleted-00000000@anonymized.invalid"
