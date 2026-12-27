import json
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.product import Product
from app.models.studio import (
    Order,
    Payment,
    PaymentState,
    PaymentWebhookEvent,
    TagDesign,
    TagDesignVariant,
    TagShape,
)
from app.models.user import User, UserRole
from app.services.payment_service import (
    PaymentService,
    RazorpayClient,
    compute_hmac_sha256_hex,
)

TEST_KEY_ID = "rzp_test_pawback123456"
TEST_KEY_SECRET = "test_secret_pawback_hmac_key_only"
TEST_WEBHOOK_SECRET = "test_webhook_secret_pawback_only"


class FakeRazorpayGateway(RazorpayClient):
    """Deterministic in-memory stand-in for Razorpay Orders & Payments REST APIs."""

    def __init__(self, settings) -> None:
        super().__init__(settings)
        self.created_orders: list[dict[str, Any]] = []
        self.payments: dict[str, dict[str, Any]] = {}
        self._seq = 0

    def create_order(
        self,
        *,
        amount_paise: int,
        currency: str,
        receipt: str,
        notes: dict[str, str],
    ) -> dict[str, Any]:
        self._require_credentials()
        self._seq += 1
        rp_id = f"order_test_{self._seq:06d}"
        data = {
            "id": rp_id,
            "entity": "order",
            "amount": amount_paise,
            "currency": currency,
            "receipt": receipt,
            "status": "created",
            "notes": notes,
        }
        self.created_orders.append(data)
        return data

    def fetch_payment(self, razorpay_payment_id: str) -> dict[str, Any]:
        self._require_credentials()
        return self.payments[razorpay_payment_id]


def _make_user(db: Session, email: str, role: UserRole = UserRole.OWNER) -> User:
    user = User(
        full_name="Payment Tester",
        email=email,
        phone="+919876543210",
        password_hash=hash_password("PayPass123!"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, email: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": "PayPass123!"})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def _seed_cart(
    client: TestClient,
    db: Session,
    headers: dict[str, str],
    *,
    quantity: int = 1,
    slug_suffix: str = "pay",
) -> dict[str, Any]:
    prod = Product(
        slug=f"acrylic-{slug_suffix}",
        name="Acrylic QR Tags",
        description="Test acrylic tag",
        material="3mm Cast Acrylic",
        price_paise=25000,
        stock_quantity=25,
        is_active=True,
        display_order=1,
    )
    db.add(prod)
    db.flush()

    design = TagDesign(
        product_id=prod.id,
        slug=f"acrylic-round-{slug_suffix}",
        name="Minimal Round",
        description="Minimal round design",
        base_shape=TagShape.ROUND,
        template_configuration={
            "dimensions_mm": "32 × 32 mm",
            "max_name_length": 14,
            "supports_phone": False,
            "supports_message": False,
            "fonts": ["Manrope"],
            "decorations": ["none", "paw"],
        },
        is_active=True,
        display_order=1,
    )
    db.add(design)
    db.flush()

    db.add(
        TagDesignVariant(
            design_id=design.id,
            colour="Sage Green",
            colour_hex="#5C8D76",
            finish="Glossy",
            shape=TagShape.ROUND,
            additional_price_paise=5000,
            is_available=True,
        )
    )
    db.commit()

    pet_id = client.post(
        "/api/v1/pets", json={"name": "Coco", "species": "DOG"}, headers=headers
    ).json()["id"]
    cust = client.post(
        "/api/v1/customizations",
        json={
            "pet_id": pet_id,
            "design_id": str(design.id),
            "shape": "ROUND",
            "colour": "Sage Green",
            "finish": "Glossy",
            "pet_name_display": "Coco",
            "font": "Manrope",
            "decoration": "paw",
        },
        headers=headers,
    )
    assert cust.status_code == 201, cust.text
    c_id = cust.json()["id"]

    cart = client.post(
        "/api/v1/cart/items",
        json={"customization_id": c_id, "quantity": quantity},
        headers=headers,
    )
    assert cart.status_code == 200, cart.text
    return {"customization_id": c_id, "cart": cart.json()}


def _shipping_payload() -> dict[str, Any]:
    return {
        "full_name": "Payment Tester",
        "phone": "+919876543210",
        "address_line1": "42 Indiranagar 100ft Rd",
        "city": "Bengaluru",
        "state": "Karnataka",
        "postal_code": "560038",
        "country": "India",
    }


def _configure_test_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAZORPAY_KEY_ID", TEST_KEY_ID)
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", TEST_KEY_SECRET)
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET)
    monkeypatch.setenv("RAZORPAY_MODE", "test")
    get_settings.cache_clear()


def _install_fake_gateway(
    monkeypatch: pytest.MonkeyPatch,
) -> FakeRazorpayGateway:
    _configure_test_keys(monkeypatch)
    fake = FakeRazorpayGateway(get_settings())
    orig_init = PaymentService.__init__

    def patched_init(self, db, gateway=None):
        orig_init(self, db, gateway=gateway or fake)

    monkeypatch.setattr(PaymentService, "__init__", patched_init)
    return fake


def test_rejects_live_razorpay_key_in_settings(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_forbidden123")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", TEST_KEY_SECRET)
    monkeypatch.setenv("RAZORPAY_MODE", "test")
    get_settings.cache_clear()
    with pytest.raises(ValueError, match="Live Razorpay keys are forbidden"):
        get_settings()
    get_settings.cache_clear()


def test_razorpay_full_lifecycle_all_ten_scenarios(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
):
    fake = _install_fake_gateway(monkeypatch)
    try:
        owner = _make_user(db_session, "pay-owner@example.com")
        other = _make_user(db_session, "pay-other@example.com")
        h_owner = _login(client, owner.email)
        h_other = _login(client, other.email)

        seeded = _seed_cart(client, db_session, h_owner, quantity=1, slug_suffix="main")
        c_id = seeded["customization_id"]
        # 25000 base + 5000 variant = 30000 subtotal + 4900 shipping = 34900 paise
        expected_total = 34900
        assert seeded["cart"]["total_paise"] == expected_total

        # P0 check: invalid Indian PIN / phone rejected before touching Razorpay
        bad_pin = client.post(
            "/api/payments/create-order",
            json={
                "shipping_address": {**_shipping_payload(), "postal_code": "123"},
                "idempotency_key": "idem-bad-pin",
            },
            headers=h_owner,
        )
        assert bad_pin.status_code == 422

        bad_phone = client.post(
            "/api/payments/create-order",
            json={
                "shipping_address": {**_shipping_payload(), "phone": "12345"},
                "idempotency_key": "idem-bad-phone",
            },
            headers=h_owner,
        )
        assert bad_phone.status_code == 422

        # Scenario 8: Tampered frontend amount is rejected (never trusted!)
        tampered = client.post(
            "/api/payments/create-order",
            json={
                "shipping_address": _shipping_payload(),
                "amount_paise": 100,
                "idempotency_key": "idem-tampered",
            },
            headers=h_owner,
        )
        assert tampered.status_code == 409
        assert tampered.json()["error"]["code"] == "AMOUNT_MISMATCH"
        assert len(fake.created_orders) == 0

        # Scenario 3: Create pending order via exact /api/payments/create-order route
        created = client.post(
            "/api/payments/create-order",
            json={
                "shipping_address": _shipping_payload(),
                "expected_total_paise": expected_total,
                "idempotency_key": "idem-checkout-1",
            },
            headers=h_owner,
        )
        assert created.status_code == 200, created.text
        c_data = created.json()
        order_id = c_data["order_id"]
        rp_order_id = c_data["razorpay_order_id"]
        assert c_data["amount_paise"] == expected_total
        assert c_data["razorpay_key_id"] == TEST_KEY_ID
        assert c_data["payment_state"] == "pending"
        assert c_data["fulfilment_status"] == "awaiting_payment"
        assert TEST_KEY_SECRET not in created.text
        assert len(fake.created_orders) == 1

        # Cart remains intact while payment is pending/dismissed; artwork stays locked
        assert client.get("/api/v1/cart", headers=h_owner).json()["item_count"] == 1
        assert (
            client.get(f"/api/v1/customizations/{c_id}/artwork", headers=h_owner).status_code == 403
        )

        # Other user cannot inspect payment status (RBAC)
        assert client.get(f"/api/payments/status/{order_id}", headers=h_other).status_code == 403

        # Scenario 3 + 4: Closing checkout and retrying reuses the SAME order & Razorpay order ID
        retried = client.post(
            "/api/payments/create-order",
            json={"order_id": order_id},
            headers=h_owner,
        )
        assert retried.status_code == 200
        assert retried.json()["order_id"] == order_id
        assert retried.json()["razorpay_order_id"] == rp_order_id
        assert len(fake.created_orders) == 1

        # Same idempotency key also prevents duplicate pending orders
        idem_dup = client.post(
            "/api/payments/create-order",
            json={"shipping_address": _shipping_payload(), "idempotency_key": "idem-checkout-1"},
            headers=h_owner,
        )
        assert idem_dup.status_code == 200
        assert idem_dup.json()["order_id"] == order_id

        # Scenario 5: Invalid payment signature is rejected and never marks paid
        bad_verify = client.post(
            "/api/payments/verify",
            json={
                "order_id": order_id,
                "razorpay_order_id": rp_order_id,
                "razorpay_payment_id": "pay_bad_sig_001",
                "razorpay_signature": "deadbeef" * 8,
            },
            headers=h_owner,
        )
        assert bad_verify.status_code == 400
        assert bad_verify.json()["error"]["code"] == "INVALID_PAYMENT_SIGNATURE"
        st_after_bad = client.get(f"/api/payments/status/{order_id}", headers=h_owner).json()
        assert st_after_bad["payment_state"] == "failed"
        assert st_after_bad["fulfilment_status"] == "awaiting_payment"
        assert st_after_bad["can_retry"] is True

        # P0 check: record-failure preserves failed attempt as its own row in payments
        rec_fail = client.post(
            "/api/payments/record-failure",
            json={
                "order_id": order_id,
                "razorpay_order_id": rp_order_id,
                "razorpay_payment_id": "pay_modal_fail_001",
                "error_code": "BAD_REQUEST_ERROR",
                "error_description": "Card declined at bank page.",
            },
            headers=h_owner,
        )
        assert rec_fail.status_code == 200
        assert rec_fail.json()["payment_state"] == "failed"

        # Scenario 2: Failed payment confirmed by gateway stays awaiting_payment & retryable
        fail_pay_id = "pay_failed_002"
        fake.payments[fail_pay_id] = {
            "id": fail_pay_id,
            "order_id": rp_order_id,
            "amount": expected_total,
            "currency": "INR",
            "status": "failed",
            "method": "card",
            "error_code": "BAD_REQUEST_ERROR",
            "error_description": "Card declined in test mode.",
        }
        fail_sig = compute_hmac_sha256_hex(TEST_KEY_SECRET, f"{rp_order_id}|{fail_pay_id}")
        fail_verify = client.post(
            "/api/payments/verify",
            json={
                "order_id": order_id,
                "razorpay_order_id": rp_order_id,
                "razorpay_payment_id": fail_pay_id,
                "razorpay_signature": fail_sig,
            },
            headers=h_owner,
        )
        assert fail_verify.status_code == 200
        assert fail_verify.json()["captured"] is False
        assert fail_verify.json()["order"]["payment_state"] == "failed"
        assert fail_verify.json()["order"]["fulfilment_status"] == "awaiting_payment"

        # Scenario 9: Authorized (NOT captured) must NOT enter production_queue or unlock SVG
        auth_pay_id = "pay_auth_only_003"
        fake.payments[auth_pay_id] = {
            "id": auth_pay_id,
            "order_id": rp_order_id,
            "amount": expected_total,
            "currency": "INR",
            "status": "authorized",
            "method": "upi",
        }
        auth_sig = compute_hmac_sha256_hex(TEST_KEY_SECRET, f"{rp_order_id}|{auth_pay_id}")
        auth_verify = client.post(
            "/api/payments/verify",
            json={
                "order_id": order_id,
                "razorpay_order_id": rp_order_id,
                "razorpay_payment_id": auth_pay_id,
                "razorpay_signature": auth_sig,
            },
            headers=h_owner,
        )
        assert auth_verify.status_code == 200
        assert auth_verify.json()["verified"] is True
        assert auth_verify.json()["captured"] is False
        assert auth_verify.json()["order"]["payment_state"] == "authorized"
        assert auth_verify.json()["order"]["fulfilment_status"] == "awaiting_payment"
        assert (
            client.get(f"/api/v1/customizations/{c_id}/artwork", headers=h_owner).status_code == 403
        )

        # Scenario 1: Payment succeeds & captured -> production_queue, clears cart, unlocks SVG
        cap_pay_id = "pay_captured_004"
        fake.payments[cap_pay_id] = {
            "id": cap_pay_id,
            "order_id": rp_order_id,
            "amount": expected_total,
            "currency": "INR",
            "status": "captured",
            "method": "card",
        }
        cap_sig = compute_hmac_sha256_hex(TEST_KEY_SECRET, f"{rp_order_id}|{cap_pay_id}")
        cap_verify = client.post(
            "/api/payments/verify",
            json={
                "order_id": order_id,
                "razorpay_order_id": rp_order_id,
                "razorpay_payment_id": cap_pay_id,
                "razorpay_signature": cap_sig,
            },
            headers=h_owner,
        )
        assert cap_verify.status_code == 200, cap_verify.text
        cap_body = cap_verify.json()
        assert cap_body["verified"] is True
        assert cap_body["captured"] is True
        assert cap_body["order"]["payment_state"] == "captured"
        assert cap_body["order"]["fulfilment_status"] == "production_queue"
        assert cap_body["order"]["verified_captured"] is True
        assert cap_body["order"]["can_retry"] is False

        # Cart cleared & SVG unlocked after capture
        assert client.get("/api/v1/cart", headers=h_owner).json()["item_count"] == 0
        assert (
            client.get(f"/api/v1/customizations/{c_id}/artwork", headers=h_owner).status_code == 200
        )

        # Cannot retry an already captured order
        paid_retry = client.post(
            "/api/payments/create-order", json={"order_id": order_id}, headers=h_owner
        )
        assert paid_retry.status_code == 409
        assert paid_retry.json()["error"]["code"] == "ALREADY_PAID"

        # Scenario 10: Refreshing order confirmation returns authoritative server state
        refreshed = client.get(f"/api/payments/status/{order_id}", headers=h_owner)
        assert refreshed.status_code == 200
        assert refreshed.json()["payment_state"] == "captured"
        assert refreshed.json()["fulfilment_status"] == "production_queue"
        assert refreshed.json()["razorpay_payment_id"] == cap_pay_id

        # Only 1 Order exists in DB for this owner (zero duplicate orders)
        orders_in_db = list(
            db_session.scalars(select(Order).where(Order.owner_id == owner.id)).all()
        )
        assert len(orders_in_db) == 1

        # Scenario 6: Duplicate webhook delivery is strictly idempotent & bad signature rejected
        bad_wh = client.post(
            "/api/payments/webhook",
            content=b'{"event":"payment.captured"}',
            headers={"X-Razorpay-Signature": "wrong", "Content-Type": "application/json"},
        )
        assert bad_wh.status_code == 400

        wh_payload = json.dumps(
            {
                "event": "payment.captured",
                "payload": {
                    "payment": {
                        "entity": {
                            "id": cap_pay_id,
                            "order_id": rp_order_id,
                            "amount": expected_total,
                            "currency": "INR",
                            "status": "captured",
                            "method": "card",
                        }
                    }
                },
            }
        ).encode("utf-8")
        wh_sig = compute_hmac_sha256_hex(TEST_WEBHOOK_SECRET, wh_payload)

        wh_1 = client.post(
            "/api/payments/webhook",
            content=wh_payload,
            headers={
                "X-Razorpay-Signature": wh_sig,
                "X-Razorpay-Event-Id": "evt_dup_test_001",
                "Content-Type": "application/json",
            },
        )
        assert wh_1.status_code == 200 and wh_1.json()["status"] == "processed"

        wh_2 = client.post(
            "/api/payments/webhook",
            content=wh_payload,
            headers={
                "X-Razorpay-Signature": wh_sig,
                "X-Razorpay-Event-Id": "evt_dup_test_001",
                "Content-Type": "application/json",
            },
        )
        assert wh_2.status_code == 200 and wh_2.json()["status"] == "duplicate_ignored"
        assert (
            len(
                list(
                    db_session.scalars(
                        select(PaymentWebhookEvent).where(
                            PaymentWebhookEvent.event_id == "evt_dup_test_001"
                        )
                    ).all()
                )
            )
            == 1
        )

        # Scenario 7: Browser closes before /verify -> webhook captures & queues order!
        seeded_2 = _seed_cart(client, db_session, h_owner, quantity=2, slug_suffix="wh")
        # 2 * 30000 = 60000 >= 59900 free shipping -> 60000 paise
        order_2_resp = client.post(
            "/api/payments/create-order",
            json={
                "shipping_address": _shipping_payload(),
                "idempotency_key": "idem-browser-close",
            },
            headers=h_owner,
        )
        assert order_2_resp.status_code == 200
        order_2_id = order_2_resp.json()["order_id"]
        rp_order_2_id = order_2_resp.json()["razorpay_order_id"]

        wh_close_payload = json.dumps(
            {
                "event": "payment.captured",
                "payload": {
                    "payment": {
                        "entity": {
                            "id": "pay_webhook_only_999",
                            "order_id": rp_order_2_id,
                            "amount": 60000,
                            "currency": "INR",
                            "status": "captured",
                            "method": "upi",
                        }
                    }
                },
            }
        ).encode("utf-8")
        wh_close_sig = compute_hmac_sha256_hex(TEST_WEBHOOK_SECRET, wh_close_payload)
        wh_close = client.post(
            "/api/payments/webhook",
            content=wh_close_payload,
            headers={
                "X-Razorpay-Signature": wh_close_sig,
                "X-Razorpay-Event-Id": "evt_browser_close_999",
                "Content-Type": "application/json",
            },
        )
        assert wh_close.status_code == 200 and wh_close.json()["status"] == "processed"

        # Status reflects webhook capture, cart cleared, SVG unlocked
        st_2 = client.get(f"/api/payments/status/{order_2_id}", headers=h_owner).json()
        assert st_2["payment_state"] == "captured"
        assert st_2["fulfilment_status"] == "production_queue"
        assert st_2["razorpay_payment_id"] == "pay_webhook_only_999"
        assert client.get("/api/v1/cart", headers=h_owner).json()["item_count"] == 0
        assert (
            client.get(
                f"/api/v1/customizations/{seeded_2['customization_id']}/artwork",
                headers=h_owner,
            ).status_code
            == 200
        )

        # Verify refund webhook updates states cleanly
        wh_refund_payload = json.dumps(
            {
                "event": "refund.processed",
                "payload": {
                    "refund": {
                        "entity": {
                            "id": "rfnd_test_001",
                            "payment_id": "pay_webhook_only_999",
                        }
                    }
                },
            }
        ).encode("utf-8")
        wh_refund_sig = compute_hmac_sha256_hex(TEST_WEBHOOK_SECRET, wh_refund_payload)
        assert (
            client.post(
                "/api/payments/webhook",
                content=wh_refund_payload,
                headers={
                    "X-Razorpay-Signature": wh_refund_sig,
                    "X-Razorpay-Event-Id": "evt_refund_001",
                    "Content-Type": "application/json",
                },
            ).status_code
            == 200
        )
        st_refunded = client.get(f"/api/payments/status/{order_2_id}", headers=h_owner).json()
        assert st_refunded["payment_state"] == "refunded"
        assert st_refunded["fulfilment_status"] == "cancelled"

        # Confirm Payment audit rows preserve BOTH failed and captured attempts cleanly
        attempts = list(
            db_session.scalars(select(Payment).where(Payment.order_id == order_id)).all()
        )
        attempt_ids = {a.razorpay_payment_id for a in attempts}
        assert "pay_modal_fail_001" in attempt_ids
        assert cap_pay_id in attempt_ids
        assert any(
            a.status == PaymentState.CAPTURED.value and a.signature_verified for a in attempts
        )
        # Verify stock was decremented atomically on capture (25 -> 24) and restored on refund
        prod_main = db_session.scalar(select(Product).where(Product.slug == "acrylic-main"))
        prod_wh = db_session.scalar(select(Product).where(Product.slug == "acrylic-wh"))
        assert prod_main is not None and prod_main.stock_quantity == 24
        assert prod_wh is not None and prod_wh.stock_quantity == 25  # 25 - 2 + 2 refunded
    finally:
        get_settings.cache_clear()
