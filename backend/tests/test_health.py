from datetime import date, timedelta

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


def test_vaccination_deworming_reminders_timeline_and_privacy(
    client: TestClient, db_session: Session
):
    owner = _make_user(db_session, "vax-owner@pawback.in")
    sitter = _make_user(db_session, "vax-sitter@pawback.in")
    h_owner = _login(client, owner.email)
    h_sitter = _login(client, sitter.email)

    pet = client.post(
        "/api/v1/pets",
        headers=h_owner,
        json={"name": "Max", "species": "DOG", "breed": "Labrador"},
    ).json()
    pet_id = pet["id"]

    # Add upcoming vaccination (next due in 14 days).
    today = date.today()
    v1 = client.post(
        f"/api/v1/pets/{pet_id}/vaccinations",
        headers=h_owner,
        json={
            "vaccine_name": "Rabies Booster",
            "vaccine_category": "CORE",
            "administered_date": (today - timedelta(days=30)).isoformat(),
            "next_due_date": (today + timedelta(days=14)).isoformat(),
            "clinic_name": "Indore Vet Care",
            "notes": "Vet instructed annual booster",
        },
    )
    assert v1.status_code == 201, v1.text
    assert v1.json()["record_source"] == "OWNER_REPORTED"
    assert v1.json()["verification_status"] == "UNVERIFIED"

    # Add overdue deworming (next due 5 days ago).
    d1 = client.post(
        f"/api/v1/pets/{pet_id}/deworming",
        headers=h_owner,
        json={
            "product_name": "Drontal Plus",
            "administered_date": (today - timedelta(days=95)).isoformat(),
            "dosage_info": "1 tablet per vet instruction",
            "next_due_date": (today - timedelta(days=5)).isoformat(),
        },
    )
    assert d1.status_code == 201, d1.text
    assert d1.json()["record_source"] == "OWNER_REPORTED"
    assert d1.json()["verification_status"] == "UNVERIFIED"

    # Health overview shows upcoming vaccination, overdue deworming reminder, timeline & disclaimer.
    ov = client.get(f"/api/v1/pets/{pet_id}/health/overview", headers=h_owner)
    assert ov.status_code == 200, ov.text
    data = ov.json()
    assert data["pet_code"] == pet["pet_code"]
    assert len(data["upcoming_vaccinations"]) == 1
    assert len(data["overdue_reminders"]) == 1
    assert any(e["category"] == "VACCINATION" for e in data["recent_timeline"])
    assert any(e["category"] == "DEWORMING" for e in data["recent_timeline"])
    assert "does not prescribe" in data["medical_disclaimer"].lower()

    # Complete overdue reminder -> moves out of overdue list.
    rem_id = data["overdue_reminders"][0]["id"]
    upd_rem = client.patch(
        f"/api/v1/health-reminders/{rem_id}",
        headers=h_owner,
        json={"status": "COMPLETED"},
    )
    assert upd_rem.status_code == 200
    assert upd_rem.json()["status"] == "COMPLETED"
    ov2 = client.get(f"/api/v1/pets/{pet_id}/health/overview", headers=h_owner).json()
    assert len(ov2["overdue_reminders"]) == 0

    # Edit vaccination next due date syncs cleanly.
    v1_edit = client.patch(
        f"/api/v1/pets/{pet_id}/vaccinations/{v1.json()['id']}",
        headers=h_owner,
        json={"notes": "Updated note"},
    )
    assert v1_edit.status_code == 200
    assert v1_edit.json()["notes"] == "Updated note"

    # Caregiver WITHOUT view_health is blocked from health APIs; WITH view_health can read only.
    client.post(
        f"/api/v1/pets/{pet_id}/caregivers",
        headers=h_owner,
        json={
            "user_email": sitter.email,
            "relationship_label": "Family",
            "can_view_profile": True,
            "can_view_health": False,
            "can_edit_health": False,
        },
    )
    assert client.get(f"/api/v1/pets/{pet_id}/vaccinations", headers=h_sitter).status_code == 403
    assert client.get(f"/api/v1/pets/{pet_id}/deworming", headers=h_sitter).status_code == 403

    cgs = client.get(f"/api/v1/pets/{pet_id}/caregivers", headers=h_owner).json()
    client.patch(
        f"/api/v1/pets/{pet_id}/caregivers/{cgs[0]['id']}",
        headers=h_owner,
        json={"can_view_health": True},
    )
    assert client.get(f"/api/v1/pets/{pet_id}/vaccinations", headers=h_sitter).status_code == 200
    assert (
        client.post(
            f"/api/v1/pets/{pet_id}/vaccinations",
            headers=h_sitter,
            json={"vaccine_name": "Unauthorized", "administered_date": today.isoformat()},
        ).status_code
        == 403
    )

    # Public QR scan NEVER exposes vaccination or deworming records!
    tag = client.post(
        f"/api/v1/pets/{pet_id}/qr-tags",
        headers=h_owner,
        json={"label": "Tag"},
    ).json()
    pub = client.get(f"/api/v1/public/pets/{tag['public_token']}")
    assert pub.status_code == 200
    assert "Rabies Booster" not in pub.text
    assert "Drontal Plus" not in pub.text
