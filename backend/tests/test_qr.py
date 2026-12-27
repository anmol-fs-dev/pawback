import io

from fastapi.testclient import TestClient
from PIL import Image

from app.services.qr_service import (
    generate_printable_artwork_png,
    generate_qr_png,
    generate_qr_svg,
    mask_token,
)


def _register_owner(client: TestClient, email: str, phone: str = "9876543210") -> str:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "QR Owner",
            "email": email,
            "phone": phone,
            "password": "SafePassword1",
            "confirm_password": "SafePassword1",
            "accepted_terms": True,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["access_token"]


def test_qr_png_svg_and_artwork_generation():
    url = "https://pawback.in/p/AbCdEfGhIjKlMnOpQrStUv"
    png_bytes = generate_qr_png(url)
    with Image.open(io.BytesIO(png_bytes)) as img:
        assert img.format == "PNG"
        assert img.size[0] >= 300 and img.size[0] == img.size[1]

    svg_bytes = generate_qr_svg(url)
    svg_text = svg_bytes.decode("utf-8")
    assert "<svg" in svg_text and "<path" in svg_text

    artwork = generate_printable_artwork_png(
        pet_name="Milo",
        token="AbCdEfGhIjKlMnOpQrStUv",
        url=url,
    )
    with Image.open(io.BytesIO(artwork)) as art_img:
        assert art_img.format == "PNG"
        assert art_img.size == (720, 960)

    assert mask_token("AbCdEfGhIjKlMnOpQrStUv") == "••••StUv"


def test_qr_lifecycle_public_privacy_revocation_and_replacement(client: TestClient):
    token_a = _register_owner(client, "qr-a@example.com", phone="9876543210")
    token_b = _register_owner(client, "qr-b@example.com", phone="9811122233")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Create pet with privacy-first defaults (phone/whatsapp hidden) + one private & one public note
    pet = client.post(
        "/api/v1/pets",
        json={
            "name": "Coco",
            "species": "CAT",
            "breed": "Domestic Shorthair",
            "gender": "FEMALE",
            "medical_notes": "PRIVATE VET SECRET",
            "public_medical_notes": "Needs daily inhaler",
            "behaviour_notes": "PRIVATE BEHAVIOUR NOTE",
            "public_handling_instructions": "Shy — approach slowly",
        },
        headers=headers_a,
    ).json()
    pet_id = pet["id"]

    # Add one private and one public emergency contact
    client.post(
        f"/api/v1/pets/{pet_id}/contacts",
        json={
            "contact_name": "Private Aunt",
            "phone": "9822233344",
            "priority": 1,
            "is_public": False,
        },
        headers=headers_a,
    )
    client.post(
        f"/api/v1/pets/{pet_id}/contacts",
        json={
            "contact_name": "Public Vet",
            "phone": "9833344455",
            "priority": 2,
            "is_public": True,
        },
        headers=headers_a,
    )

    # Generate QR tag
    tag_resp = client.post(
        f"/api/v1/pets/{pet_id}/qr-tags",
        json={"label": "Primary Collar"},
        headers=headers_a,
    )
    assert tag_resp.status_code == 201, tag_resp.text
    tag = tag_resp.json()
    tag_id = tag["id"]
    public_token = tag["public_token"]
    assert len(public_token) >= 20
    assert tag["status"] == "ACTIVE"
    assert pet_id not in public_token

    # Owner B CANNOT view, download, deactivate, or replace Owner A's QR tag
    assert client.get(f"/api/v1/qr-tags/{tag_id}", headers=headers_b).status_code == 403
    assert (
        client.get(f"/api/v1/qr-tags/{tag_id}/download?format=png", headers=headers_b).status_code
        == 403
    )
    assert client.post(f"/api/v1/qr-tags/{tag_id}/deactivate", headers=headers_b).status_code == 403
    assert client.post(f"/api/v1/qr-tags/{tag_id}/replace", headers=headers_b).status_code == 403

    # PNG, SVG, and printable artwork downloads succeed
    png = client.get(f"/api/v1/qr-tags/{tag_id}/download?format=png", headers=headers_a)
    assert png.status_code == 200 and png.headers["content-type"] == "image/png"
    svg = client.get(f"/api/v1/qr-tags/{tag_id}/download?format=svg", headers=headers_a)
    assert svg.status_code == 200 and "image/svg+xml" in svg.headers["content-type"]
    art = client.get(f"/api/v1/qr-tags/{tag_id}/artwork", headers=headers_a)
    assert art.status_code == 200 and art.headers["content-type"] == "image/png"

    # Dashboard summary counts real active QR tags
    summary = client.get("/api/v1/dashboard/summary", headers=headers_a).json()
    assert summary["active_qr_tags"] == 1

    # Unauthenticated public lookup returns sanitized profile only
    pub = client.get(f"/api/v1/public/pets/{public_token}")
    assert pub.status_code == 200
    body = pub.json()
    assert body["state"] == "OK"
    p = body["pet"]
    assert p["name"] == "Coco"
    assert p["public_medical_notes"] == "Needs daily inhaler"
    assert p["show_call_button"] is False
    assert p["show_whatsapp_button"] is False
    assert p["owner_phone"] is None
    assert p["whatsapp_url"] is None
    assert "id" not in p
    assert "owner_id" not in p
    assert "PRIVATE VET SECRET" not in str(body)
    assert "PRIVATE BEHAVIOUR NOTE" not in str(body)
    assert [c["contact_name"] for c in p["public_contacts"]] == ["Public Vet"]

    # Unknown token returns NOT_FOUND safely
    missing = client.get("/api/v1/public/pets/totally_invalid_token_value")
    assert missing.status_code == 200
    assert missing.json()["state"] == "NOT_FOUND"
    assert missing.json()["pet"] is None

    # Enable direct call & WhatsApp — public response reflects immediately
    client.put(
        f"/api/v1/pets/{pet_id}",
        json={"public_show_phone": True, "public_show_whatsapp": True},
        headers=headers_a,
    )
    pub2 = client.get(f"/api/v1/public/pets/{public_token}").json()["pet"]
    assert pub2["show_call_button"] is True
    assert pub2["owner_phone"] == "+919876543210"
    assert pub2["show_whatsapp_button"] is True
    assert "https://wa.me/919876543210?text=" in pub2["whatsapp_url"]

    # Replace tag in a single transaction -> old tag REPLACED & blocked publicly
    rep = client.post(
        f"/api/v1/qr-tags/{tag_id}/replace",
        json={"label": "Steel Upgrade", "activate_immediately": True},
        headers=headers_a,
    )
    assert rep.status_code == 201
    new_tag = rep.json()
    new_token = new_tag["public_token"]
    assert new_token != public_token
    assert new_tag["status"] == "ACTIVE"

    old_pub = client.get(f"/api/v1/public/pets/{public_token}").json()
    assert old_pub["state"] == "INACTIVE_TAG"
    assert old_pub["pet"] is None

    new_pub = client.get(f"/api/v1/public/pets/{new_token}").json()
    assert new_pub["state"] == "OK"
    assert new_pub["pet"]["name"] == "Coco"

    # Old tag history preserved with replaced_by_id
    all_tags = client.get(f"/api/v1/pets/{pet_id}/qr-tags", headers=headers_a).json()
    old_row = next(t for t in all_tags if t["id"] == tag_id)
    assert old_row["status"] == "REPLACED"
    assert old_row["replaced_by_id"] == new_tag["id"]

    # Deactivate/revoke new tag -> immediately blocked publicly
    rev = client.post(f"/api/v1/qr-tags/{new_tag['id']}/deactivate", headers=headers_a)
    assert rev.status_code == 200
    assert rev.json()["status"] == "REVOKED"
    assert client.get(f"/api/v1/public/pets/{new_token}").json()["state"] == "INACTIVE_TAG"

    # Re-create active tag, then archive pet -> public lookup returns ARCHIVED_PET safely
    third = client.post(f"/api/v1/pets/{pet_id}/qr-tags", json={}, headers=headers_a).json()
    client.delete(f"/api/v1/pets/{pet_id}", headers=headers_a)
    arch_pub = client.get(f"/api/v1/public/pets/{third['public_token']}").json()
    assert arch_pub["state"] == "ARCHIVED_PET"
    assert arch_pub["pet"] is None
