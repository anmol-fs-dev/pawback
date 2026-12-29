from datetime import date
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.user import User, UserRole


def _make_user(db: Session, email: str, role: UserRole = UserRole.OWNER) -> User:
    user = User(
        full_name="Test Parent",
        email=email,
        phone="+919876543210",
        password_hash=hash_password("ProfilePass123!"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, email: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": "ProfilePass123!"})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_pet_profile_fields_mandatory_optional_parent_prefs_and_privacy(
    client: TestClient, db_session: Session
):
    owner = _make_user(db_session, "profile-owner@pawback.in")
    stranger = _make_user(db_session, "profile-stranger@pawback.in")
    h_owner = _login(client, owner.email)
    h_stranger = _login(client, stranger.email)

    # 1. Mandatory validation: empty pet name rejected
    bad = client.post("/api/v1/pets", headers=h_owner, json={"name": "  ", "species": "DOG"})
    assert bad.status_code == 422

    # 2. Recommended fields can ALL be omitted (name + new species RABBIT only!)
    minimal = client.post(
        "/api/v1/pets",
        headers=h_owner,
        json={"name": "Thumper", "species": "RABBIT"},
    )
    assert minimal.status_code == 201, minimal.text
    assert minimal.json()["weight_value"] is None
    assert minimal.json()["dietary_restrictions"] is None
    assert minimal.json()["microchip_status"] is None

    # 3. Full recommended fields: weight, microchip_status, estimated age,
    # dietary restrictions, multi-entry owner-reported allergies & conditions
    full = client.post(
        "/api/v1/pets",
        headers=h_owner,
        json={
            "name": "Buddy",
            "species": "BIRD",
            "breed": "Unknown",
            "gender": "UNKNOWN",
            "approximate_age": "3 years",
            "weight_value": 1.25,
            "weight_unit": "KG",
            "weight_recorded_at": date.today().isoformat(),
            "colour": "Emerald green",
            "identifying_marks": "Blue wing band",
            "sterilisation_status": "UNKNOWN",
            "microchip_status": "NO",
            "dietary_restrictions": ["NO_DAIRY", "LOW_FAT"],
            "dietary_restrictions_notes": "Pellets and fresh greens only",
            "known_allergies": ["Peanuts", "Sunflower oil"],
            "medical_conditions": ["Feather plucking history"],
        },
    )
    assert full.status_code == 201, full.text
    pet = full.json()
    pet_id = pet["id"]
    assert Decimal(str(pet["weight_value"])) == Decimal("1.25")
    assert pet["weight_unit"] == "KG"
    assert pet["date_of_birth"] is None  # never invent a DOB from estimated age!
    assert pet["approximate_age"] == "3 years"
    assert pet["microchip_status"] == "NO"
    assert pet["dietary_restrictions"] == ["NO_DAIRY", "LOW_FAT"]

    # Multiple allergies & conditions saved as OWNER_REPORTED / UNVERIFIED medical_events
    allergy_events = client.get(
        f"/api/v1/pets/{pet_id}/medical-events?category=ALLERGY", headers=h_owner
    ).json()
    assert len(allergy_events) == 2
    assert all(e["record_source"] == "OWNER_REPORTED" for e in allergy_events)
    assert all(e["verification_status"] == "UNVERIFIED" for e in allergy_events)

    cond_events = client.get(
        f"/api/v1/pets/{pet_id}/medical-events?category=CONDITION", headers=h_owner
    ).json()
    assert len(cond_events) == 1
    assert cond_events[0]["title"] == "Feather plucking history"

    # 4. Update weight & reject unauthorized update
    upd = client.put(
        f"/api/v1/pets/{pet_id}",
        headers=h_owner,
        json={"weight_value": 1.4, "weight_unit": "KG", "microchip_status": "UNKNOWN"},
    )
    assert upd.status_code == 200
    assert Decimal(str(upd.json()["weight_value"])) == Decimal("1.4")
    assert upd.json()["microchip_status"] == "UNKNOWN"

    assert (
        client.put(f"/api/v1/pets/{pet_id}", headers=h_stranger, json={"name": "Nope"}).status_code
        == 403
    )

    # 5. Public QR scan NEVER exposes private health/dietary/weight/microchip/owner fields
    tag = client.post(
        f"/api/v1/pets/{pet_id}/qr-tags", headers=h_owner, json={"label": "Cage Tag"}
    ).json()
    pub = client.get(f"/api/v1/public/pets/{tag['public_token']}")
    assert pub.status_code == 200
    assert "NO_DAIRY" not in pub.text
    assert "Peanuts" not in pub.text
    assert "Feather plucking" not in pub.text
    assert "Pellets and fresh greens" not in pub.text
    assert "weight_value" not in pub.text

    # 6. Parent preferences, marketing consent separation, emergency contact method & pet_count
    prof = client.put(
        "/api/v1/users/me",
        headers=h_owner,
        json={
            "city": "Indore",
            "state": "Madhya Pradesh",
            "preferred_language": "hi",
            "preferred_contact_method": "WHATSAPP",
            "notify_health_reminders": True,
            "notify_recovery_alerts": True,
            "marketing_opt_in": False,
            "emergency_contact_method": "PHONE_CALL",
        },
    )
    assert prof.status_code == 200, prof.text
    u = prof.json()
    assert u["city"] == "Indore"
    assert u["state"] == "Madhya Pradesh"
    assert u["preferred_language"] == "hi"
    assert u["marketing_opt_in"] is False
    assert u["marketing_opt_in_at"] is None
    assert u["emergency_contact_method"] == "PHONE_CALL"
    assert u["pet_count"] == 2  # computed dynamically from registered pets!

    # Enabling marketing sets timestamp cleanly without affecting notification prefs
    prof2 = client.put("/api/v1/users/me", headers=h_owner, json={"marketing_opt_in": True})
    assert prof2.status_code == 200
    assert prof2.json()["marketing_opt_in"] is True
    assert prof2.json()["marketing_opt_in_at"] is not None
    assert prof2.json()["notify_health_reminders"] is True

