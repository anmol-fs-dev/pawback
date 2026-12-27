import csv
import io
import zipfile
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.audit import AdminAuditLog
from app.models.product import Product
from app.models.qr import QRInventoryStatus, QRSalesChannel, QRTag, QRTagStatus
from app.models.studio import (
    FulfilmentStatus,
    Order,
    PaymentState,
    TagDesign,
    TagDesignVariant,
    TagShape,
)
from app.models.user import User, UserRole
from app.services.payment_service import compute_hmac_sha256_hex
from tests.test_payments import (
    TEST_KEY_SECRET,
    _install_fake_gateway,
)


def _make_user(db: Session, email: str, role: UserRole = UserRole.OWNER) -> User:
    user = User(
        full_name="Activation User",
        email=email,
        phone="+919876543210",
        password_hash=hash_password("ActPass123!"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, email: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": "ActPass123!"})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def _seed_product_and_design(db: Session, suffix: str = "act") -> tuple[Product, TagDesign]:
    prod = Product(
        slug=f"polymer-{suffix}",
        name="Waterproof Polymer Tag",
        description="Lightweight polymer tag",
        material="Waterproof Polymer",
        price_paise=19900,
        stock_quantity=100,
        is_active=True,
        display_order=1,
    )
    db.add(prod)
    db.flush()

    design = TagDesign(
        product_id=prod.id,
        slug=f"poly-round-{suffix}",
        name="Classic Round",
        description="Classic round polymer tag",
        base_shape=TagShape.ROUND,
        template_configuration={
            "dimensions_mm": "30 mm",
            "max_name_length": 18,
            "fonts": ["Manrope", "Inter"],
            "decorations": ["none", "paw"],
            "supports_phone": True,
            "supports_message": True,
            "qr_placements": ["center", "bottom"],
        },
        is_active=True,
        display_order=1,
    )
    db.add(design)
    db.flush()

    variant = TagDesignVariant(
        design_id=design.id,
        colour="Forest Green",
        colour_hex="#164E41",
        finish="Matte",
        shape=TagShape.ROUND,
        additional_price_paise=0,
        is_available=True,
    )
    db.add(variant)
    db.commit()
    db.refresh(prod)
    db.refresh(design)
    return prod, design


def _parse_batch_zip(content: bytes) -> tuple[list[dict[str, str]], dict[str, str], str]:
    with zipfile.ZipFile(io.BytesIO(content), "r") as zf:
        manifest_raw = zf.read("manifest.csv").decode("utf-8")
        rows = list(csv.DictReader(io.StringIO(manifest_raw)))
        svgs = {
            name: zf.read(name).decode("utf-8")
            for name in zf.namelist()
            if name.startswith("qr_svgs/") and name.endswith(".svg")
        }
        cards_html = zf.read("activation_cards.html").decode("utf-8")
    return rows, svgs, cards_html


def test_retail_batch_50_unique_hashed_and_svg_url_only(client: TestClient, db_session: Session):
    """Test Group A: 50 unique tokens/serials/codes, hashed storage, SVG URL-only, zero leaks."""
    _make_user(db_session, "admin_batch@pawback.in", role=UserRole.ADMIN)
    admin_headers = _login(client, "admin_batch@pawback.in")
    prod, design = _seed_product_and_design(db_session, "batch50")

    resp = client.post(
        "/api/v1/admin/retail-batches/generate",
        headers=admin_headers,
        json={
            "batch_name": "Launch Store Batch",
            "product_id": str(prod.id),
            "design_id": str(design.id),
            "quantity": 50,
            "sales_channel": "RETAIL",
        },
    )
    assert resp.status_code == 201, resp.text
    assert resp.headers["content-type"] == "application/zip"
    assert "no-store" in resp.headers.get("cache-control", "")

    rows, svgs, cards_html = _parse_batch_zip(resp.content)
    assert len(rows) == 50
    assert len(svgs) == 50

    tokens = {r["public_token"] for r in rows}
    serials = {r["serial_number"] for r in rows}
    codes = {r["claim_code"] for r in rows}
    assert len(tokens) == 50
    assert len(serials) == 50
    assert len(codes) == 50

    # Verify DB stores only HMAC-SHA256 hash — NEVER plaintext claim codes.
    tags = list(db_session.scalars(select(QRTag)).all())
    assert len(tags) == 50
    for r in rows:
        plain = r["claim_code"]
        tag = next(t for t in tags if t.serial_number == r["serial_number"])
        assert tag.status == QRTagStatus.UNCLAIMED
        assert tag.inventory_status == QRInventoryStatus.AVAILABLE.value
        assert tag.claim_code_hash is not None
        assert plain not in tag.claim_code_hash
        assert plain.replace("-", "") not in tag.claim_code_hash

        # QR SVG contains public URL only — NEVER the claim code.
        svg_text = svgs[f"qr_svgs/{r['serial_number']}.svg"]
        assert plain not in svg_text
        assert plain.replace("-", "") not in svg_text
        assert plain in cards_html

    # Inventory API and Audit Logs must NEVER leak plaintext claim codes.
    inv_resp = client.get(
        "/api/v1/admin/qr-inventory?page_size=100",
        headers=admin_headers,
    )
    assert inv_resp.status_code == 200
    inv_text = inv_resp.text
    for r in rows[:10]:
        assert r["claim_code"] not in inv_text
        assert r["claim_code"].replace("-", "") not in inv_text

    audit = db_session.scalar(
        select(AdminAuditLog).where(AdminAuditLog.action == "RETAIL_BATCH_GENERATED")
    )
    assert audit is not None
    audit_str = str(audit.details)
    for r in rows[:10]:
        assert r["claim_code"] not in audit_str


def test_full_claim_activate_and_single_use_wipe(client: TestClient, db_session: Session):
    """Test Group B & C: public UNCLAIMED_TAG -> verify -> claim -> OK, reuse blocked."""
    _make_user(db_session, "admin_claim@pawback.in", role=UserRole.ADMIN)
    _make_user(db_session, "owner_claim@pawback.in", role=UserRole.OWNER)
    admin_headers = _login(client, "admin_claim@pawback.in")
    owner_headers = _login(client, "owner_claim@pawback.in")
    prod, design = _seed_product_and_design(db_session, "claimflow")

    batch_resp = client.post(
        "/api/v1/admin/retail-batches/generate",
        headers=admin_headers,
        json={
            "batch_name": "Vet Clinic Pack",
            "product_id": str(prod.id),
            "design_id": str(design.id),
            "quantity": 1,
            "sales_channel": "PARTNER",
            "allocated_partner": "City Vet Clinic",
        },
    )
    assert batch_resp.status_code == 201
    rows, _, _ = _parse_batch_zip(batch_resp.content)
    token = rows[0]["public_token"]
    serial = rows[0]["serial_number"]
    claim_code = rows[0]["claim_code"]

    # Step 1: Unclaimed public lookup exposes no private data.
    pub_before = client.get(f"/api/v1/public/pets/{token}")
    assert pub_before.status_code == 200
    assert pub_before.json()["state"] == "UNCLAIMED_TAG"
    assert pub_before.json()["serial_number"] == serial
    assert pub_before.json()["pet"] is None

    # Token-only claim rejected without valid claim session JWT.
    no_jwt_claim = client.post(
        "/api/v1/activation/claim",
        headers=owner_headers,
        json={
            "claim_session_token": "invalid-token-only",
            "new_pet": {"name": "Milo", "species": "DOG"},
        },
    )
    assert no_jwt_claim.status_code in (401, 422)

    # Step 2: Verify claim code (accepts lowercase & stripped hyphen too).
    ver = client.post(
        "/api/v1/activation/verify",
        json={"public_token": token, "claim_code": claim_code.lower().replace("-", "")},
    )
    assert ver.status_code == 200, ver.text
    session_jwt = ver.json()["claim_session_token"]
    assert claim_code not in ver.text

    # Step 3: Atomically activate with a new pet profile.
    act = client.post(
        "/api/v1/activation/claim",
        headers=owner_headers,
        json={
            "claim_session_token": session_jwt,
            "new_pet": {
                "name": "Milo",
                "species": "DOG",
                "breed": "Indie",
                "public_show_phone": True,
                "public_show_whatsapp": True,
                "emergency_contact_name": "Riya",
                "emergency_contact_phone": "+919876543211",
            },
        },
    )
    assert act.status_code == 200, act.text
    assert act.json()["status"] == "ACTIVE"
    assert act.json()["pet_name"] == "Milo"

    # Verify DB wiped claim_code_hash and transitioned inventory ALLOCATED -> SOLD.
    tag = db_session.scalar(select(QRTag).where(QRTag.public_token == token))
    assert tag is not None
    assert tag.status == QRTagStatus.ACTIVE
    assert tag.inventory_status == QRInventoryStatus.SOLD.value
    assert tag.claim_code_hash is None
    assert tag.claimed_at is not None

    # Public page switches immediately to OK with pet profile.
    pub_after = client.get(f"/api/v1/public/pets/{token}")
    assert pub_after.status_code == 200
    assert pub_after.json()["state"] == "OK"
    assert pub_after.json()["pet"]["name"] == "Milo"

    # Reusing claim code or session token is permanently rejected.
    reuse_verify = client.post(
        "/api/v1/activation/verify",
        json={"public_token": token, "claim_code": claim_code},
    )
    assert reuse_verify.status_code == 409
    reuse_claim = client.post(
        "/api/v1/activation/claim",
        headers=owner_headers,
        json={
            "claim_session_token": session_jwt,
            "new_pet": {"name": "Fake", "species": "CAT"},
        },
    )
    assert reuse_claim.status_code == 409


def test_claim_lockout_after_5_failed_attempts(client: TestClient, db_session: Session):
    """Test Group C: 5 failed claim attempts lock activation with HTTP 429."""
    _make_user(db_session, "admin_lock@pawback.in", role=UserRole.ADMIN)
    admin_headers = _login(client, "admin_lock@pawback.in")
    prod, design = _seed_product_and_design(db_session, "lockout")

    batch_resp = client.post(
        "/api/v1/admin/retail-batches/generate",
        headers=admin_headers,
        json={
            "batch_name": "Lockout Test",
            "product_id": str(prod.id),
            "design_id": str(design.id),
            "quantity": 1,
            "sales_channel": "RETAIL",
        },
    )
    rows, _, _ = _parse_batch_zip(batch_resp.content)
    token = rows[0]["public_token"]
    real_code = rows[0]["claim_code"]

    for _ in range(4):
        bad = client.post(
            "/api/v1/activation/verify",
            json={"public_token": token, "claim_code": "ZZZZ-ZZZZ"},
        )
        assert bad.status_code == 400

    fifth = client.post(
        "/api/v1/activation/verify",
        json={"public_token": token, "claim_code": "ZZZZ-ZZZZ"},
    )
    assert fifth.status_code == 429

    # Even the valid code is rejected while locked out.
    locked = client.post(
        "/api/v1/activation/verify",
        json={"public_token": token, "claim_code": real_code},
    )
    assert locked.status_code == 429


def test_retail_allocate_and_block_controls(client: TestClient, db_session: Session):
    """Test Group F: Allocate moves AVAILABLE -> ALLOCATED (not SOLD); blocking disables tag."""
    _make_user(db_session, "admin_alloc@pawback.in", role=UserRole.ADMIN)
    admin_headers = _login(client, "admin_alloc@pawback.in")
    prod, design = _seed_product_and_design(db_session, "alloc")

    batch_resp = client.post(
        "/api/v1/admin/retail-batches/generate",
        headers=admin_headers,
        json={
            "batch_name": "Warehouse Stock",
            "product_id": str(prod.id),
            "design_id": str(design.id),
            "quantity": 2,
            "sales_channel": "RETAIL",
        },
    )
    rows, _, _ = _parse_batch_zip(batch_resp.content)
    batches = client.get("/api/v1/admin/retail-batches", headers=admin_headers).json()
    batch_id = batches[0]["id"]
    assert batches[0]["allocated_count"] == 0
    assert batches[0]["sold_count"] == 0

    alloc_resp = client.post(
        f"/api/v1/admin/retail-batches/{batch_id}/allocate",
        headers=admin_headers,
        json={"allocated_partner": "Indiranagar Pet Hub"},
    )
    assert alloc_resp.status_code == 200
    assert alloc_resp.json()["allocated_count"] == 2
    assert alloc_resp.json()["sold_count"] == 0

    # Block the first tag and confirm public lookup & claim verification fail safely.
    tag = db_session.scalar(select(QRTag).where(QRTag.serial_number == rows[0]["serial_number"]))
    assert tag is not None
    upd = client.patch(
        f"/api/v1/admin/qr-inventory/{tag.id}",
        headers=admin_headers,
        json={"inventory_status": "BLOCKED", "reason": "Damaged package"},
    )
    assert upd.status_code == 200
    pub = client.get(f"/api/v1/public/pets/{rows[0]['public_token']}")
    assert pub.json()["state"] == "INACTIVE_TAG"
    ver = client.post(
        "/api/v1/activation/verify",
        json={"public_token": rows[0]["public_token"], "claim_code": rows[0]["claim_code"]},
    )
    assert ver.status_code == 403


def test_buy_now_later_and_gift_checkout_preserve_unclaimed(
    client: TestClient,
    db_session: Session,
    email_sink,
    monkeypatch,
):
    """Test Group D & E: LATER/GIFT checkout without pet; unclaimed post-capture; no gift phone."""
    gateway = _install_fake_gateway(monkeypatch)
    try:
        buyer = _make_user(db_session, "buyer_gift@pawback.in", role=UserRole.OWNER)
        other = _make_user(db_session, "other_user@pawback.in", role=UserRole.OWNER)
        buyer_headers = _login(client, buyer.email)
        _login(client, other.email)
        _, design = _seed_product_and_design(db_session, "giftlater")

        # Add LATER customization without pet_id.
        c_later = client.post(
            "/api/v1/customizations",
            headers=buyer_headers,
            json={
                "setup_mode": "LATER",
                "design_id": str(design.id),
                "shape": "ROUND",
                "colour": "Forest Green",
                "finish": "Matte",
                "pet_name_display": "FUTURE PUP",
                "font": "Manrope",
                "decoration": "none",
                "owner_phone_print": "+919876543210",
            },
        )
        assert c_later.status_code == 201, c_later.text
        assert c_later.json()["pet_id"] is None
        assert c_later.json()["setup_mode"] == "LATER"

        # Add GIFT customization without pet_id (buyer phone must be stripped server-side).
        c_gift = client.post(
            "/api/v1/customizations",
            headers=buyer_headers,
            json={
                "setup_mode": "GIFT",
                "design_id": str(design.id),
                "shape": "ROUND",
                "colour": "Forest Green",
                "finish": "Matte",
                "pet_name_display": "LUCKY",
                "font": "Manrope",
                "decoration": "none",
                "owner_phone_print": "+919876543210",
            },
        )
        assert c_gift.status_code == 201, c_gift.text
        assert c_gift.json()["pet_id"] is None
        assert c_gift.json()["customization_data"]["owner_phone_print"] is None

        # Add both to cart & complete mocked Razorpay capture.
        assert (
            client.post(
                "/api/v1/cart/items",
                headers=buyer_headers,
                json={"customization_id": c_later.json()["id"], "quantity": 1},
            ).status_code
            == 200
        )
        assert (
            client.post(
                "/api/v1/cart/items",
                headers=buyer_headers,
                json={"customization_id": c_gift.json()["id"], "quantity": 1},
            ).status_code
            == 200
        )

        rp_order_resp = client.post(
            "/api/payments/create-order",
            headers=buyer_headers,
            json={
                "shipping_address": {
                    "full_name": "Buyer One",
                    "phone": "9876543210",
                    "address_line1": "12 MG Road",
                    "city": "Bengaluru",
                    "state": "Karnataka",
                    "postal_code": "560001",
                    "country": "India",
                },
                "idempotency_key": "gift-later-idem-001",
            },
        )
        assert rp_order_resp.status_code == 200, rp_order_resp.text
        ord_data: dict[str, Any] = rp_order_resp.json()
        rp_order_id = ord_data["razorpay_order_id"]
        pay_id = "pay_gift_later_0001"
        gateway.payments[pay_id] = {
            "id": pay_id,
            "order_id": rp_order_id,
            "amount": ord_data["amount_paise"],
            "currency": "INR",
            "status": "captured",
            "method": "upi",
        }
        sig = compute_hmac_sha256_hex(TEST_KEY_SECRET, f"{rp_order_id}|{pay_id}")
        verify_resp = client.post(
            "/api/payments/verify",
            headers=buyer_headers,
            json={
                "order_id": ord_data["order_id"],
                "razorpay_order_id": rp_order_id,
                "razorpay_payment_id": pay_id,
                "razorpay_signature": sig,
            },
        )
        assert verify_resp.status_code == 200, verify_resp.text
        assert verify_resp.json()["captured"] is True

        order = db_session.scalar(select(Order).where(Order.razorpay_order_id == rp_order_id))
        assert order is not None
        assert order.payment_state == PaymentState.CAPTURED.value
        assert order.fulfilment_status == FulfilmentStatus.PRODUCTION_QUEUE.value

        later_tag = db_session.scalar(
            select(QRTag).where(QRTag.public_token == c_later.json()["qr_public_token"])
        )
        gift_tag = db_session.scalar(
            select(QRTag).where(QRTag.public_token == c_gift.json()["qr_public_token"])
        )
        assert later_tag is not None and gift_tag is not None
        assert later_tag.status == QRTagStatus.UNCLAIMED
        assert later_tag.inventory_status == QRInventoryStatus.SOLD.value
        assert later_tag.sales_channel == QRSalesChannel.ONLINE_LATER.value
        assert later_tag.owner_user_id == buyer.id

        assert gift_tag.status == QRTagStatus.UNCLAIMED
        assert gift_tag.inventory_status == QRInventoryStatus.SOLD.value
        assert gift_tag.sales_channel == QRSalesChannel.GIFT.value
        assert gift_tag.owner_user_id is None

        # Confirmation email includes activation guidance for both LATER and GIFT.
        assert any(
            "activate your tag later" in m.body_text.lower()
            and "gift tag instructions" in m.body_text.lower()
            for m in email_sink.sent
        )

        # Buyer's My Tags lists the ONLINE_LATER tag, NOT the unowned GIFT tag.
        my_tags = client.get("/api/v1/my-tags", headers=buyer_headers).json()
        my_serials = {t["serial_number"] for t in my_tags}
        assert later_tag.serial_number in my_serials
        assert gift_tag.serial_number not in my_serials
    finally:
        get_settings.cache_clear()
