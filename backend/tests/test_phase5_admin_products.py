from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.user import User, UserRole


def _make_user(db: Session, email: str, role: UserRole) -> User:
    u = User(
        full_name=f"{role.value} User",
        email=email,
        phone="+919876543210",
        password_hash=hash_password("AdminPass123"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def _login(client: TestClient, email: str) -> dict[str, str]:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "AdminPass123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_products_admin_ops_moderation_analytics_and_rbac(client: TestClient, db_session: Session):
    owner = _make_user(db_session, "p5-owner@example.com", UserRole.OWNER)
    support = _make_user(db_session, "p5-support@example.com", UserRole.SUPPORT)
    admin = _make_user(db_session, "p5-admin@example.com", UserRole.ADMIN)

    h_owner = _login(client, owner.email)
    h_support = _login(client, support.email)
    h_admin = _login(client, admin.email)

    # Owner cannot access admin dashboard or create products
    assert client.get("/api/v1/admin/dashboard", headers=h_owner).status_code == 403
    assert client.get("/api/v1/admin/analytics", headers=h_owner).status_code == 403
    assert client.get("/api/v1/admin/audit-logs", headers=h_support).status_code == 403

    # Create product as ADMIN (SUPPORT rejected with 403)
    prod_payload = {
        "slug": "test-steel-tag",
        "name": "Test Steel Tag",
        "description": "Durable brushed stainless steel tag for testing.",
        "material": "304 Stainless Steel",
        "price_paise": 29900,
        "stock_quantity": 50,
    }
    assert (
        client.post("/api/v1/admin/products", json=prod_payload, headers=h_support).status_code
        == 403
    )
    created_prod = client.post("/api/v1/admin/products", json=prod_payload, headers=h_admin)
    assert created_prod.status_code == 201, created_prod.text
    prod_id = created_prod.json()["id"]

    # Public catalogue shows active product without auth
    pub_prods = client.get("/api/v1/products")
    assert pub_prods.status_code == 200
    assert any(p["id"] == prod_id for p in pub_prods.json())

    # Update & deactivate product
    upd = client.put(
        f"/api/v1/admin/products/{prod_id}",
        json={"price_paise": 34900, "stock_quantity": 40},
        headers=h_admin,
    )
    assert upd.status_code == 200 and upd.json()["price_paise"] == 34900

    # Owner creates pet, QR tag, scan, missing status, found report
    pet_id = client.post(
        "/api/v1/pets",
        json={"name": "Rocky", "species": "DOG", "breed": "Beagle"},
        headers=h_owner,
    ).json()["id"]
    tag = client.post(f"/api/v1/pets/{pet_id}/qr-tags", json={}, headers=h_owner).json()
    client.post(
        f"/api/v1/public/pets/{tag['public_token']}/scan", json={"anonymous_session_id": "s1"}
    )
    client.post(f"/api/v1/pets/{pet_id}/lost", json={"note": "Lost test"}, headers=h_owner)
    rep = client.post(
        f"/api/v1/public/pets/{tag['public_token']}/found-reports",
        json={
            "finder_name": "Sam",
            "finder_phone": "9811122233",
            "message": "Found Rocky safe nearby.",
            "location_consent": False,
            "contact_consent": True,
        },
    ).json()

    # Admin dashboard & analytics reflect real DB data
    dash = client.get("/api/v1/admin/dashboard", headers=h_admin)
    assert dash.status_code == 200
    d = dash.json()
    assert d["total_users"] == 3
    assert d["total_pets"] == 1
    assert d["missing_pets"] == 1
    assert d["active_qr_tags"] == 1
    assert d["total_scans"] == 1
    assert d["open_found_reports"] == 1

    # Admin QR tag list masks full public_token
    qr_list = client.get("/api/v1/admin/qr-tags", headers=h_support).json()
    assert qr_list["total"] == 1
    assert "public_token" not in qr_list["items"][0]
    assert qr_list["items"][0]["masked_token"].startswith("••••")

    # SUPPORT can moderate found report status; ADMIN can revoke QR & archive pet
    mod = client.patch(
        f"/api/v1/admin/reports/{rep['report_id']}",
        json={"status": "SPAM", "reason": "Test spam moderation"},
        headers=h_support,
    )
    assert mod.status_code == 200 and mod.json()["status"] == "SPAM"

    assert (
        client.post(f"/api/v1/admin/qr-tags/{tag['id']}/revoke", headers=h_support).status_code
        == 403
    )
    rev = client.post(
        f"/api/v1/admin/qr-tags/{tag['id']}/revoke",
        json={"reason": "Suspicious activity"},
        headers=h_admin,
    )
    assert rev.status_code == 200 and rev.json()["status"] == "REVOKED"

    # Analytics endpoint returns daily series and disclaimer
    analytics = client.get("/api/v1/admin/analytics?window_days=7", headers=h_admin)
    assert analytics.status_code == 200
    a = analytics.json()
    assert len(a["scans_by_day"]) == 7
    assert a["total_scans"] == 1
    assert a["recovery_rate_percent"] == 0.0
    assert "deferred" in a["data_note"].lower()

    # Audit logs recorded admin/support actions
    logs = client.get("/api/v1/admin/audit-logs", headers=h_admin).json()
    actions = {item["action"] for item in logs["items"]}
    assert {
        "PRODUCT_CREATED",
        "PRODUCT_UPDATED",
        "FOUND_REPORT_MODERATED",
        "QR_TAG_REVOKED",
    } <= actions

    # Deactivate product hides it from public catalogue
    assert client.delete(f"/api/v1/admin/products/{prod_id}", headers=h_admin).status_code == 200
    assert not any(p["id"] == prod_id for p in client.get("/api/v1/products").json())
