import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.exceptions import AppException
from app.services.storage_service import StoredObject, validate_and_process_pet_image


class FakeStorageProvider:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.deleted_keys: list[str] = []

    def upload(self, *, key: str, data: bytes, content_type: str) -> StoredObject:
        self.objects[key] = data
        return StoredObject(
            key=key, url=f"https://example.supabase.co/storage/v1/object/public/pet-photos/{key}"
        )

    def delete(self, *, key: str) -> None:
        self.deleted_keys.append(key)
        self.objects.pop(key, None)


def _make_test_image(
    fmt: str = "JPEG", size: tuple[int, int] = (1600, 1200), color: str = "green"
) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", size, color=color)
    img.save(buf, format=fmt)
    return buf.getvalue()


def _register_and_token(client: TestClient, email: str) -> str:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Pet Owner",
            "email": email,
            "phone": "9876543210",
            "password": "SafePassword1",
            "confirm_password": "SafePassword1",
            "accepted_terms": True,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["access_token"]


def test_image_validation_resizes_converts_webp_and_rejects_bad_files():
    raw_jpeg = _make_test_image("JPEG", (1800, 1200))
    processed, content_type = validate_and_process_pet_image(raw_jpeg, max_size_mb=5)
    assert content_type == "image/webp"
    with Image.open(io.BytesIO(processed)) as out:
        assert out.format == "WEBP"
        assert max(out.size) <= 1200
        assert not out.getexif()

    with pytest.raises(AppException) as empty_exc:
        validate_and_process_pet_image(b"")
    assert empty_exc.value.code == "EMPTY_FILE"

    with pytest.raises(AppException) as bad_exc:
        validate_and_process_pet_image(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>")
    assert bad_exc.value.code == "INVALID_IMAGE_CONTENT"

    with pytest.raises(AppException) as big_exc:
        validate_and_process_pet_image(b"x" * (2 * 1024 * 1024), max_size_mb=1)
    assert big_exc.value.code == "FILE_TOO_LARGE"


def test_pet_crud_photo_replace_contacts_archive_and_owner_isolation(
    client: TestClient, monkeypatch
):
    fake_storage = FakeStorageProvider()
    import app.services.pet_service as pet_service_mod

    monkeypatch.setattr(pet_service_mod, "get_storage_provider", lambda: fake_storage)

    token_a = _register_and_token(client, "owner-a@example.com")
    token_b = _register_and_token(client, "owner-b@example.com")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Create pet for Owner A (privacy defaults checked)
    create_resp = client.post(
        "/api/v1/pets",
        json={
            "name": "Milo",
            "species": "DOG",
            "breed": "Indie",
            "gender": "MALE",
            "allergies": "Chicken",
            "public_handling_instructions": "Calm and friendly, loves treats.",
        },
        headers=headers_a,
    )
    assert create_resp.status_code == 201, create_resp.text
    pet = create_resp.json()
    pet_id = pet["id"]
    assert pet["status"] == "ACTIVE"
    assert pet["public_show_phone"] is False
    assert pet["public_show_whatsapp"] is False

    # Owner B CANNOT view, update, upload photo, add contact, or archive Owner A's pet
    assert client.get(f"/api/v1/pets/{pet_id}", headers=headers_b).status_code == 403
    assert (
        client.put(f"/api/v1/pets/{pet_id}", json={"name": "Stolen"}, headers=headers_b).status_code
        == 403
    )
    assert client.delete(f"/api/v1/pets/{pet_id}", headers=headers_b).status_code == 403
    assert (
        client.post(
            f"/api/v1/pets/{pet_id}/contacts",
            json={"contact_name": "Evil", "phone": "9811122233"},
            headers=headers_b,
        ).status_code
        == 403
    )

    # Owner A uploads first photo, then replaces it (old object deleted)
    img1 = _make_test_image("JPEG", (800, 600), "green")
    up1 = client.post(
        f"/api/v1/pets/{pet_id}/photo",
        files={"file": ("milo.jpg", img1, "image/jpeg")},
        headers=headers_a,
    )
    assert up1.status_code == 200, up1.text
    first_url = up1.json()["photo_url"]
    assert first_url.endswith(".webp")
    assert len(fake_storage.objects) == 1

    img2 = _make_test_image("PNG", (600, 600), "blue")
    up2 = client.post(
        f"/api/v1/pets/{pet_id}/photo",
        files={"file": ("milo2.png", img2, "image/png")},
        headers=headers_a,
    )
    assert up2.status_code == 200, up2.text
    assert up2.json()["photo_url"] != first_url
    assert len(fake_storage.deleted_keys) == 1

    # Emergency contacts CRUD & priority order
    c2 = client.post(
        f"/api/v1/pets/{pet_id}/contacts",
        json={
            "contact_name": "Backup Sister",
            "phone": "9822233344",
            "priority": 2,
            "is_public": False,
        },
        headers=headers_a,
    )
    assert c2.status_code == 201
    c1 = client.post(
        f"/api/v1/pets/{pet_id}/contacts",
        json={
            "contact_name": "Primary Partner",
            "phone": "9811122233",
            "priority": 1,
            "is_public": True,
        },
        headers=headers_a,
    )
    assert c1.status_code == 201
    assert c1.json()["phone"] == "+919811122233"

    listed_contacts = client.get(f"/api/v1/pets/{pet_id}/contacts", headers=headers_a).json()
    assert [c["priority"] for c in listed_contacts] == [1, 2]

    # Update pet
    upd = client.put(
        f"/api/v1/pets/{pet_id}",
        json={"breed": "Indian Pariah", "public_show_whatsapp": True},
        headers=headers_a,
    )
    assert upd.status_code == 200
    assert upd.json()["breed"] == "Indian Pariah"
    assert upd.json()["public_show_whatsapp"] is True

    # Dashboard summary reflects real DB counts
    summary = client.get("/api/v1/dashboard/summary", headers=headers_a).json()
    assert summary["total_pets"] == 1
    assert summary["active_pets"] == 1
    assert summary["emergency_contacts_count"] == 2
    assert len(summary["recent_pets"]) == 1

    # Soft-archive hides from default list, keeps record accessible with include_archived=true
    archived = client.delete(f"/api/v1/pets/{pet_id}", headers=headers_a)
    assert archived.status_code == 200
    assert archived.json()["status"] == "ARCHIVED"
    assert archived.json()["archived_at"] is not None

    default_list = client.get("/api/v1/pets", headers=headers_a).json()
    assert default_list == []
    with_archived = client.get("/api/v1/pets?include_archived=true", headers=headers_a).json()
    assert len(with_archived) == 1
    assert with_archived[0]["status"] == "ARCHIVED"

    # Delete contact
    del_c = client.delete(f"/api/v1/pets/{pet_id}/contacts/{c2.json()['id']}", headers=headers_a)
    assert del_c.status_code == 200
