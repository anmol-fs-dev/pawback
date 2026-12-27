from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.product import Product
from app.models.studio import (
    FulfilmentStatus,
    PaymentState,
    PaymentStatus,
    TagDesign,
    TagDesignVariant,
    TagShape,
)
from app.models.user import User, UserRole


def _user(db: Session, email: str, role: UserRole) -> User:
    u = User(
        full_name=f"{role.value} Tester",
        email=email,
        phone="+919876543210",
        password_hash=hash_password("StudioPass123"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def _auth_header(client: TestClient, email: str) -> dict[str, str]:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "StudioPass123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_tag_design_studio_customization_artwork_cart_and_order_snapshot(
    client: TestClient, db_session: Session
):
    owner = _user(db_session, "studio-owner@example.com", UserRole.OWNER)
    other = _user(db_session, "studio-other@example.com", UserRole.OWNER)
    admin = _user(db_session, "studio-admin@example.com", UserRole.ADMIN)
    support = _user(db_session, "studio-support@example.com", UserRole.SUPPORT)

    h_owner = _auth_header(client, owner.email)
    h_other = _auth_header(client, other.email)
    h_admin = _auth_header(client, admin.email)
    h_support = _auth_header(client, support.email)

    # Seed product + design + supported variant
    prod = Product(
        slug="steel-studio-test",
        name="Stainless Steel QR Tags",
        description="Test steel tags",
        material="304 Stainless Steel",
        price_paise=29900,
        stock_quantity=20,
        is_active=True,
        display_order=1,
    )
    db_session.add(prod)
    db_session.flush()

    design = TagDesign(
        product_id=prod.id,
        slug="steel-round-studio",
        name="Classic Round",
        description="Test round design",
        base_shape=TagShape.ROUND,
        template_configuration={
            "dimensions_mm": "35 × 35 mm",
            "max_name_length": 12,
            "supports_phone": True,
            "supports_message": True,
            "fonts": ["Manrope", "Inter"],
            "decorations": ["none", "paw", "star"],
        },
        is_active=True,
        display_order=1,
    )
    db_session.add(design)
    db_session.flush()

    db_session.add(
        TagDesignVariant(
            design_id=design.id,
            colour="Silver",
            colour_hex="#C9D1D5",
            finish="Brushed",
            shape=TagShape.ROUND,
            additional_price_paise=2000,
            is_available=True,
        )
    )
    db_session.commit()

    # Public category & design endpoints
    cats = client.get("/api/v1/tag-categories").json()
    assert len(cats) == 1 and cats[0]["design_count"] == 1
    assert cats[0]["starting_price_paise"] == 31900

    # Create pet + existing QR tag
    pet_id = client.post(
        "/api/v1/pets",
        json={"name": "Milo", "species": "DOG"},
        headers=h_owner,
    ).json()["id"]
    qr_tag = client.post(f"/api/v1/pets/{pet_id}/qr-tags", json={}, headers=h_owner).json()

    # Reject unsupported colour/finish combo
    bad = client.post(
        "/api/v1/customizations",
        json={
            "pet_id": pet_id,
            "design_id": str(design.id),
            "shape": "ROUND",
            "colour": "Neon Purple",
            "finish": "Brushed",
            "pet_name_display": "Milo",
            "font": "Manrope",
            "decoration": "paw",
        },
        headers=h_owner,
    )
    assert bad.status_code == 400 and bad.json()["error"]["code"] == "UNSUPPORTED_VARIANT"

    # Reject excessive name length
    too_long = client.post(
        "/api/v1/customizations",
        json={
            "pet_id": pet_id,
            "design_id": str(design.id),
            "shape": "ROUND",
            "colour": "Silver",
            "finish": "Brushed",
            "pet_name_display": "SuperDuperLongName",
            "font": "Manrope",
            "decoration": "paw",
        },
        headers=h_owner,
    )
    assert too_long.status_code == 400 and too_long.json()["error"]["code"] == "NAME_TOO_LONG"

    # Valid customization reuses Milo's existing permanent QR token
    cust = client.post(
        "/api/v1/customizations",
        json={
            "pet_id": pet_id,
            "design_id": str(design.id),
            "shape": "ROUND",
            "colour": "Silver",
            "finish": "Brushed",
            "pet_name_display": "Milo",
            "font": "Manrope",
            "decoration": "paw",
            "owner_phone_print": "+919876543210",
            "short_message": "Call if found",
        },
        headers=h_owner,
    )
    assert cust.status_code == 201, cust.text
    c_data = cust.json()
    assert c_data["qr_tag_id"] == qr_tag["id"]
    assert c_data["qr_public_token"] == qr_tag["public_token"]
    assert c_data["unit_price_paise"] == 31900

    # Other user cannot access customization or artwork
    assert client.get(f"/api/v1/customizations/{c_data['id']}", headers=h_other).status_code == 403
    assert (
        client.get(f"/api/v1/customizations/{c_data['id']}/artwork", headers=h_other).status_code
        == 403
    )

    # Unpaid draft customization artwork is locked for owners (allowed for admin/support ops)
    unpaid_art = client.get(f"/api/v1/customizations/{c_data['id']}/artwork", headers=h_owner)
    assert unpaid_art.status_code == 403
    assert unpaid_art.json()["error"]["code"] == "ARTWORK_LOCKED"
    adm_art = client.get(f"/api/v1/customizations/{c_data['id']}/artwork", headers=h_admin)
    assert adm_art.status_code == 200 and "image/svg+xml" in adm_art.headers["content-type"]
    sup_art = client.get(f"/api/v1/customizations/{c_data['id']}/artwork", headers=h_support)
    assert sup_art.status_code == 200 and "image/svg+xml" in sup_art.headers["content-type"]
    assert "<svg" in adm_art.text and "MILO" in adm_art.text and "<rect " in adm_art.text

    # Persistent cart CRUD & server-side pricing
    cart = client.post(
        "/api/v1/cart/items",
        json={"customization_id": c_data["id"], "quantity": 2},
        headers=h_owner,
    ).json()
    assert cart["item_count"] == 2
    assert cart["subtotal_paise"] == 63800
    assert cart["shipping_paise"] == 0  # Free shipping >= ₹599
    assert cart["total_paise"] == 63800

    # Legacy deferred POST /api/v1/orders is retired (410 Gone) so all checkouts use Razorpay
    order_resp = client.post(
        "/api/v1/orders",
        json={
            "shipping_address": {
                "full_name": "Studio Owner",
                "phone": "+919876543210",
                "address_line1": "12 MG Road",
                "city": "Bengaluru",
                "state": "Karnataka",
                "postal_code": "560001",
            },
            "notes": "Please test scan before dispatch.",
        },
        headers=h_owner,
    )
    assert order_resp.status_code == 410, order_resp.text
    assert order_resp.json()["error"]["code"] == "CHECKOUT_MOVED_TO_PAYMENTS"

    # Cart remains intact and unpaid artwork remains locked
    assert client.get("/api/v1/cart", headers=h_owner).json()["item_count"] == 2
    deferred_art = client.get(f"/api/v1/customizations/{c_data['id']}/artwork", headers=h_owner)
    assert deferred_art.status_code == 403
    assert deferred_art.json()["error"]["code"] == "ARTWORK_LOCKED"

    # Service-level snapshot + capture artwork unlock still works
    from app.schemas.studio import CreateOrderRequest
    from app.services.studio_service import StudioService

    order_row = StudioService(db_session).create_order_from_cart(
        owner,
        CreateOrderRequest(
            shipping_address={
                "full_name": "Studio Owner",
                "phone": "+919876543210",
                "address_line1": "12 MG Road",
                "city": "Bengaluru",
                "state": "Karnataka",
                "postal_code": "560001",
            },
            notes="Please test scan before dispatch.",
        ),
    )
    assert order_row.total_paise == 63800
    assert order_row.payment_state == PaymentState.PENDING.value
    order_row.payment_status = PaymentStatus.PAID
    order_row.payment_state = PaymentState.CAPTURED.value
    order_row.fulfilment_status = FulfilmentStatus.PRODUCTION_QUEUE.value
    db_session.commit()
    paid_art = client.get(f"/api/v1/customizations/{c_data['id']}/artwork", headers=h_owner)
    assert paid_art.status_code == 200 and "image/svg+xml" in paid_art.headers["content-type"]
    assert "<svg" in paid_art.text and "MILO" in paid_art.text and "<rect " in paid_art.text

    # Admin RBAC for tag designs
    new_design_payload = {
        "product_id": str(prod.id),
        "slug": "admin-created-hex",
        "name": "Admin Hex",
        "description": "Created via admin endpoint.",
        "base_shape": "HEXAGON",
        "variants": [
            {
                "colour": "Black",
                "colour_hex": "#1D2421",
                "finish": "Matte",
                "shape": "HEXAGON",
                "additional_price_paise": 3000,
            }
        ],
    }
    assert (
        client.post(
            "/api/v1/admin/tag-designs", json=new_design_payload, headers=h_support
        ).status_code
        == 403
    )
    adm_create = client.post("/api/v1/admin/tag-designs", json=new_design_payload, headers=h_admin)
    assert adm_create.status_code == 201, adm_create.text
    assert adm_create.json()["starting_price_paise"] == 32900

    # QR Management returns latest saved design metadata and reuses token on redesign
    qr_list = client.get(f"/api/v1/pets/{pet_id}/qr-tags", headers=h_owner).json()
    assert len(qr_list) == 1
    assert qr_list[0]["id"] == qr_tag["id"]
    assert qr_list[0]["latest_design"]["design_name"] == "Classic Round"
    assert qr_list[0]["latest_design"]["pet_name_display"] == "Milo"

    # Redesigning with qr_placement='back' on steel succeeds & does NOT create a new token
    redesign = client.post(
        "/api/v1/customizations",
        json={
            "pet_id": pet_id,
            "design_id": str(design.id),
            "qr_tag_id": qr_tag["id"],
            "shape": "ROUND",
            "colour": "Silver",
            "finish": "Brushed",
            "pet_name_display": "Milo Jr",
            "font": "Inter",
            "decoration": "star",
            "qr_placement": "back",
        },
        headers=h_owner,
    )
    assert redesign.status_code == 201, redesign.text
    assert redesign.json()["qr_tag_id"] == qr_tag["id"]
    assert redesign.json()["qr_public_token"] == qr_tag["public_token"]
    assert redesign.json()["customization_data"]["qr_placement"] == "back"
    assert len(client.get(f"/api/v1/pets/{pet_id}/qr-tags", headers=h_owner).json()) == 1

    # Revoking tag prevents customizing it and never silently reactivates it
    client.post(f"/api/v1/qr-tags/{qr_tag['id']}/deactivate", headers=h_owner)
    revoked_attempt = client.post(
        "/api/v1/customizations",
        json={
            "pet_id": pet_id,
            "design_id": str(design.id),
            "qr_tag_id": qr_tag["id"],
            "shape": "ROUND",
            "colour": "Silver",
            "finish": "Brushed",
            "pet_name_display": "Milo",
            "font": "Manrope",
            "decoration": "none",
        },
        headers=h_owner,
    )
    assert revoked_attempt.status_code == 400
    assert revoked_attempt.json()["error"]["code"] == "INVALID_QR_TAG"
    after_tag = client.get(f"/api/v1/qr-tags/{qr_tag['id']}", headers=h_owner).json()
    assert after_tag["status"] == "REVOKED"
