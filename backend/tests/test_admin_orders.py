from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.audit import AdminAuditLog
from app.models.studio import FulfilmentStatus, Order, OrderStatus, PaymentState, PaymentStatus
from app.models.user import User, UserRole


def _user(db: Session, email: str, role: UserRole) -> User:
    u = User(
        full_name=f"{role.value} User",
        email=email,
        phone="+919876543210",
        password_hash=hash_password("AdminOrd123!"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def _hdr(client: TestClient, email: str) -> dict[str, str]:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "AdminOrd123!"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_admin_orders_rbac_and_fulfilment_guard(client: TestClient, db_session: Session):
    owner = _user(db_session, "ao-owner@example.com", UserRole.OWNER)
    support = _user(db_session, "ao-support@example.com", UserRole.SUPPORT)
    admin = _user(db_session, "ao-admin@example.com", UserRole.ADMIN)

    h_owner = _hdr(client, owner.email)
    h_support = _hdr(client, support.email)
    h_admin = _hdr(client, admin.email)

    unpaid = Order(
        owner_id=owner.id,
        order_number="PB-2026-UNPAID1",
        subtotal_paise=19900,
        shipping_paise=4900,
        tax_paise=0,
        total_paise=24800,
        currency="INR",
        status=OrderStatus.PAYMENT_PENDING,
        payment_status=PaymentStatus.PENDING,
        payment_state=PaymentState.PENDING.value,
        fulfilment_status=FulfilmentStatus.AWAITING_PAYMENT.value,
        shipping_address_snapshot={"full_name": "Owner", "city": "Bengaluru"},
    )
    paid = Order(
        owner_id=owner.id,
        order_number="PB-2026-PAID001",
        subtotal_paise=29900,
        shipping_paise=4900,
        tax_paise=0,
        total_paise=34800,
        currency="INR",
        status=OrderStatus.PAID,
        payment_status=PaymentStatus.PAID,
        payment_state=PaymentState.CAPTURED.value,
        fulfilment_status=FulfilmentStatus.PRODUCTION_QUEUE.value,
        shipping_address_snapshot={"full_name": "Owner", "city": "Mumbai"},
    )
    db_session.add_all([unpaid, paid])
    db_session.commit()

    # Owners cannot access admin orders console
    assert client.get("/api/v1/admin/orders", headers=h_owner).status_code == 403

    # Support can read orders but cannot mutate fulfilment status
    listed = client.get("/api/v1/admin/orders", headers=h_support)
    assert listed.status_code == 200 and listed.json()["total"] == 2
    assert (
        client.patch(
            f"/api/v1/admin/orders/{paid.id}/fulfilment",
            json={"fulfilment_status": "in_production"},
            headers=h_support,
        ).status_code
        == 403
    )

    # Admin cannot push an unpaid order into production
    blocked = client.patch(
        f"/api/v1/admin/orders/{unpaid.id}/fulfilment",
        json={"fulfilment_status": "production_queue"},
        headers=h_admin,
    )
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "PAYMENT_NOT_CAPTURED"

    # Admin can advance a captured order and audit log is recorded
    progressed = client.patch(
        f"/api/v1/admin/orders/{paid.id}/fulfilment",
        json={"fulfilment_status": "dispatched", "reason": "Tracking #TEST123"},
        headers=h_admin,
    )
    assert progressed.status_code == 200, progressed.text
    assert progressed.json()["fulfilment_status"] == "dispatched"
    assert progressed.json()["status"] == "SHIPPED"

    logs = list(
        db_session.scalars(
            select(AdminAuditLog).where(AdminAuditLog.action == "ORDER_FULFILMENT_UPDATED")
        ).all()
    )
    assert len(logs) == 1
    assert logs[0].details["to_status"] == "dispatched"
