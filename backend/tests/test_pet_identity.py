from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.user import User, UserRole


def _make_user(db: Session, email: str, role: UserRole = UserRole.OWNER) -> User:
    user = User(
        full_name=email.split("@")[0].title(),
        email=email,
        phone="+919876543210",
        password_hash=hash_password("HealthPass123!"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, email: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": "HealthPass123!"})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_permanent_pet_id_distinct_and_preserved_across_tag_replacement(
    client: TestClient, db_session: Session
):
    owner = _make_user(db_session, "owner1@pawback.in")
    headers = _login(client, owner.email)

    p1 = client.post(
        "/api/v1/pets",
        headers=headers,
        json={
            "name": "Bruno",
            "species": "DOG",
            "breed": "Indie",
            "medical_notes": "PRIVATE: Epinephrine kept at home",
            "allergies": "PRIVATE: Chicken protein",
            "medication": "PRIVATE: Apoquel 5mg",
            "public_show_phone": True,
        },
    )
    assert p1.status_code == 201, p1.text
    pet1 = p1.json()
    pet_code = pet1["pet_code"]
    assert pet_code.startswith("PBID-")
    assert len(pet_code) == 14
    assert pet_code != pet1["id"]
    assert pet_code != owner.id

    p2 = client.post(
        "/api/v1/pets",
        headers=headers,
        json={"name": "Mimi", "species": "CAT"},
    )
    assert p2.status_code == 201
    assert p2.json()["pet_code"] != pet_code

    # Link first QR tag, then second tag, then replace — pet_code NEVER changes.
    t1 = client.post(
        f"/api/v1/pets/{pet1['id']}/qr-tags",
        headers=headers,
        json={"label": "Primary Collar"},
    )
    assert t1.status_code == 201
    assert pet_code != t1.json()["public_token"]
    assert pet_code != t1.json()["serial_number"]

    t2 = client.post(
        f"/api/v1/pets/{pet1['id']}/qr-tags",
        headers=headers,
        json={"label": "Harness Backup"},
    )
    assert t2.status_code == 201

    rep = client.post(
        f"/api/v1/qr-tags/{t1.json()['id']}/replace",
        headers=headers,
        json={"label": "Replacement Collar", "activate_immediately": True},
    )
    assert rep.status_code == 201

    pet_after = client.get(f"/api/v1/pets/{pet1['id']}", headers=headers).json()
    assert pet_after["pet_code"] == pet_code

    # Public QR scan NEVER exposes pet_code or private medical fields.
    pub = client.get(f"/api/v1/public/pets/{rep.json()['public_token']}")
    assert pub.status_code == 200
    pub_text = pub.text
    assert pet_code not in pub_text
    assert "PRIVATE:" not in pub_text

    # Audit history records creation, tag links, and replacement.
    hist = client.get(f"/api/v1/pets/{pet1['id']}/identity-history", headers=headers)
    assert hist.status_code == 200
    event_types = {e["event_type"] for e in hist.json()}
    assert "PET_CREATED" in event_types
    assert "QR_TAG_LINKED" in event_types
    assert "QR_TAG_REPLACED" in event_types


def test_caregiver_granular_permissions_and_revocation(client: TestClient, db_session: Session):
    owner = _make_user(db_session, "cg-owner@pawback.in")
    sitter = _make_user(db_session, "cg-sitter@pawback.in")
    stranger = _make_user(db_session, "cg-stranger@pawback.in")
    h_owner = _login(client, owner.email)
    h_sitter = _login(client, sitter.email)
    h_stranger = _login(client, stranger.email)

    pet = client.post(
        "/api/v1/pets",
        headers=h_owner,
        json={
            "name": "Pepper",
            "species": "DOG",
            "medical_notes": "PRIVATE: Insulin twice daily",
            "allergies": "PRIVATE: Beef",
        },
    ).json()

    # Stranger blocked before sharing.
    assert client.get(f"/api/v1/pets/{pet['id']}", headers=h_stranger).status_code == 403

    # Add sitter with profile view ONLY (no edit, no health view).
    cg = client.post(
        f"/api/v1/pets/{pet['id']}/caregivers",
        headers=h_owner,
        json={
            "user_email": sitter.email,
            "relationship_label": "Dog Walker",
            "can_view_profile": True,
            "can_edit_profile": False,
            "can_view_health": False,
            "can_edit_health": False,
            "can_receive_reminders": True,
        },
    )
    assert cg.status_code == 201, cg.text
    cg_id = cg.json()["id"]

    # Shared-with-me endpoint lists the pet cleanly (not shadowed by /pets/{pet_id}).
    shared = client.get("/api/v1/pets/shared-with-me", headers=h_sitter)
    assert shared.status_code == 200
    assert any(s["pet_code"] == pet["pet_code"] for s in shared.json())

    # Sitter sees profile, but private health notes are REDACTED.
    sitter_view = client.get(f"/api/v1/pets/{pet['id']}", headers=h_sitter)
    assert sitter_view.status_code == 200
    assert sitter_view.json()["name"] == "Pepper"
    assert sitter_view.json()["medical_notes"] is None
    assert sitter_view.json()["allergies"] is None

    # Sitter cannot edit profile without can_edit_profile.
    edit_denied = client.put(
        f"/api/v1/pets/{pet['id']}",
        headers=h_sitter,
        json={"colour": "Black"},
    )
    assert edit_denied.status_code == 403

    # Owner grants can_view_health -> sitter now sees private medical notes.
    upd = client.patch(
        f"/api/v1/pets/{pet['id']}/caregivers/{cg_id}",
        headers=h_owner,
        json={"can_view_health": True},
    )
    assert upd.status_code == 200
    sitter_health_view = client.get(f"/api/v1/pets/{pet['id']}", headers=h_sitter)
    assert sitter_health_view.json()["medical_notes"] == "PRIVATE: Insulin twice daily"

    # Owner revokes caregiver -> access immediately blocked.
    rev = client.delete(f"/api/v1/pets/{pet['id']}/caregivers/{cg_id}", headers=h_owner)
    assert rev.status_code == 200
    assert rev.json()["status"] == "REVOKED"
    assert client.get(f"/api/v1/pets/{pet['id']}", headers=h_sitter).status_code == 403


def test_ownership_transfer_preserves_pet_id_and_protects_private_history(
    client: TestClient, db_session: Session
):
    old_owner = _make_user(db_session, "xfer-old@pawback.in")
    new_owner = _make_user(db_session, "xfer-new@pawback.in")
    old_sitter = _make_user(db_session, "xfer-sitter@pawback.in")
    h_old = _login(client, old_owner.email)
    h_new = _login(client, new_owner.email)
    h_sitter = _login(client, old_sitter.email)

    pet = client.post(
        "/api/v1/pets",
        headers=h_old,
        json={
            "name": "Rocky",
            "species": "DOG",
            "medical_notes": "PRIOR OWNER SECRET NOTE",
        },
    ).json()
    pet_code = pet["pet_code"]

    # Add previous caregiver.
    client.post(
        f"/api/v1/pets/{pet['id']}/caregivers",
        headers=h_old,
        json={
            "user_email": old_sitter.email,
            "relationship_label": "Sitter",
            "can_view_profile": True,
        },
    )

    # Initiate transfer WITHOUT sharing previous private medical history.
    tr = client.post(
        f"/api/v1/pets/{pet['id']}/transfers",
        headers=h_old,
        json={
            "to_email": new_owner.email,
            "include_health_history": False,
            "revoke_existing_caregivers": True,
            "transfer_note": "Adopting Rocky to new family",
        },
    )
    assert tr.status_code == 201, tr.text
    tr_id = tr.json()["id"]

    # Accept transfer as new owner.
    acc = client.post(f"/api/v1/ownership-transfers/{tr_id}/accept", headers=h_new)
    assert acc.status_code == 200, acc.text
    assert acc.json()["status"] == "ACCEPTED"

    # Permanent Pet ID MUST be identical; old owner & old sitter lose access; prior notes hidden.
    new_view = client.get(f"/api/v1/pets/{pet['id']}", headers=h_new)
    assert new_view.status_code == 200
    assert new_view.json()["pet_code"] == pet_code
    assert new_view.json()["owner_id"] == str(new_owner.id)
    assert new_view.json()["health_history_restricted_before"] is not None
    assert new_view.json()["medical_notes"] is None

    assert client.get(f"/api/v1/pets/{pet['id']}", headers=h_old).status_code == 403
    assert client.get(f"/api/v1/pets/{pet['id']}", headers=h_sitter).status_code == 403

    # Audit history persists under the new owner.
    hist = client.get(f"/api/v1/pets/{pet['id']}/identity-history", headers=h_new)
    assert hist.status_code == 200
    events = {e["event_type"] for e in hist.json()}
    assert "OWNERSHIP_TRANSFER_INITIATED" in events
    assert "OWNERSHIP_TRANSFER_ACCEPTED" in events
