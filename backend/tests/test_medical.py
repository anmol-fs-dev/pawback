from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.user import User, UserRole

PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"
JPEG_BYTES = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00"
)


def _make_user(db: Session, email: str, role: UserRole = UserRole.OWNER) -> User:
    user = User(
        full_name=email.split("@")[0].title(),
        email=email,
        phone="+919876543210",
        password_hash=hash_password("MedicalPass123!"),
        role=role,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, email: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": "MedicalPass123!"})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_private_medical_documents_validation_access_and_audit(
    client: TestClient, db_session: Session
):
    owner = _make_user(db_session, "med-owner@pawback.in")
    sitter = _make_user(db_session, "med-sitter@pawback.in")
    stranger = _make_user(db_session, "med-stranger@pawback.in")
    h_owner = _login(client, owner.email)
    h_sitter = _login(client, sitter.email)
    h_stranger = _login(client, stranger.email)

    pet = client.post(
        "/api/v1/pets",
        headers=h_owner,
        json={"name": "Milo", "species": "CAT", "breed": "Domestic Shorthair"},
    ).json()
    pet_id = pet["id"]

    # Reject spoofed executable & SVG disguised as PDF/PNG.
    bad_exe = client.post(
        f"/api/v1/pets/{pet_id}/medical-documents",
        headers=h_owner,
        files={"file": ("report.pdf", b"MZ\x90\x00fake-exe", "application/pdf")},
        data={"category": "BLOOD_TEST", "title": "Spoofed EXE"},
    )
    assert bad_exe.status_code == 400
    assert bad_exe.json()["error"]["code"] == "INVALID_DOCUMENT_TYPE"

    bad_svg = client.post(
        f"/api/v1/pets/{pet_id}/medical-documents",
        headers=h_owner,
        files={"file": ("scan.png", b"<svg onload=alert(1)></svg>", "image/png")},
        data={"category": "IMAGING", "title": "Spoofed SVG"},
    )
    assert bad_svg.status_code == 400
    assert bad_svg.json()["error"]["code"] == "INVALID_DOCUMENT_TYPE"

    # Upload valid PDF, JPEG, and PNG.
    pdf_resp = client.post(
        f"/api/v1/pets/{pet_id}/medical-documents",
        headers=h_owner,
        files={"file": ("../../blood_panel.pdf", PDF_BYTES, "application/pdf")},
        data={
            "category": "BLOOD_TEST",
            "title": "Annual Blood Panel",
            "event_date": date.today().isoformat(),
        },
    )
    assert pdf_resp.status_code == 201, pdf_resp.text
    pdf_doc = pdf_resp.json()
    assert "storage_key" not in pdf_doc
    assert ".." not in pdf_doc["original_filename"]
    assert pdf_doc["mime_type"] == "application/pdf"
    assert pdf_doc["record_source"] == "OWNER_REPORTED"
    assert pdf_doc["verification_status"] == "UNVERIFIED"

    jpg_resp = client.post(
        f"/api/v1/pets/{pet_id}/medical-documents",
        headers=h_owner,
        files={"file": ("rx.jpg", JPEG_BYTES, "image/jpeg")},
        data={"category": "PRESCRIPTION", "title": "Vet Prescription Photo"},
    )
    assert jpg_resp.status_code == 201, jpg_resp.text
    assert jpg_resp.json()["mime_type"] == "image/jpeg"

    png_resp = client.post(
        f"/api/v1/pets/{pet_id}/medical-documents",
        headers=h_owner,
        files={"file": ("xray.png", PNG_BYTES, "image/png")},
        data={"category": "IMAGING", "title": "Chest X-Ray Copy"},
    )
    assert png_resp.status_code == 201, png_resp.text
    assert png_resp.json()["mime_type"] == "image/png"

    # Ensure list omits storage_key and supports category filter.
    docs = client.get(f"/api/v1/pets/{pet_id}/medical-documents", headers=h_owner).json()
    assert len(docs) == 3
    assert all("storage_key" not in d for d in docs)
    filtered = client.get(
        f"/api/v1/pets/{pet_id}/medical-documents?category=BLOOD_TEST", headers=h_owner
    ).json()
    assert len(filtered) == 1
    assert filtered[0]["id"] == pdf_doc["id"]

    # Create a structured medical event linked to the PDF.
    ev_resp = client.post(
        f"/api/v1/pets/{pet_id}/medical-events",
        headers=h_owner,
        json={
            "event_category": "ALLERGY",
            "title": "Chicken Protein Sensitivity",
            "summary": "Owner-reported reaction noted by vet.",
            "event_date": date.today().isoformat(),
            "clinic_name": "Indore Pet Clinic",
            "document_id": pdf_doc["id"],
        },
    )
    assert ev_resp.status_code == 201, ev_resp.text
    ev = ev_resp.json()
    assert ev["record_source"] == "OWNER_REPORTED"
    assert ev["verification_status"] == "UNVERIFIED"

    # Health overview timeline includes MEDICAL_EVENT and DOCUMENT entries.
    ov = client.get(f"/api/v1/pets/{pet_id}/health/overview", headers=h_owner)
    assert ov.status_code == 200, ov.text
    categories = {item["category"] for item in ov.json()["recent_timeline"]}
    assert "MEDICAL_EVENT" in categories
    assert "DOCUMENT" in categories

    # Issue access URL & download bytes with strict security headers.
    access = client.get(
        f"/api/v1/pets/{pet_id}/medical-documents/{pdf_doc['id']}/access-url",
        headers=h_owner,
    )
    assert access.status_code == 200, access.text
    access_data = access.json()
    assert access_data["uses_authenticated_proxy"] is True
    assert f"/medical-documents/{pdf_doc['id']}/download" in access_data["access_url"]

    dl = client.get(
        f"/api/v1/pets/{pet_id}/medical-documents/{pdf_doc['id']}/download",
        headers=h_owner,
    )
    assert dl.status_code == 200
    assert dl.content == PDF_BYTES
    assert dl.headers["cache-control"] == "no-store"
    assert dl.headers["x-content-type-options"] == "nosniff"

    # Stranger is blocked from documents, download, events, and audit logs.
    assert (
        client.get(f"/api/v1/pets/{pet_id}/medical-documents", headers=h_stranger).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/pets/{pet_id}/medical-documents/{pdf_doc['id']}/download",
            headers=h_stranger,
        ).status_code
        == 403
    )
    assert (
        client.get(f"/api/v1/pets/{pet_id}/medical-events", headers=h_stranger).status_code == 403
    )
    assert (
        client.get(f"/api/v1/pets/{pet_id}/healthcare-access-logs", headers=h_stranger).status_code
        == 403
    )

    # Caregiver without view_health gets 403; with view_health only can read/download, not mutate.
    cg = client.post(
        f"/api/v1/pets/{pet_id}/caregivers",
        headers=h_owner,
        json={
            "user_email": sitter.email,
            "relationship_label": "Sitter",
            "can_view_profile": True,
            "can_view_health": False,
            "can_edit_health": False,
        },
    ).json()
    assert (
        client.get(f"/api/v1/pets/{pet_id}/medical-documents", headers=h_sitter).status_code == 403
    )
    assert client.get(f"/api/v1/pets/{pet_id}/medical-events", headers=h_sitter).status_code == 403

    client.patch(
        f"/api/v1/pets/{pet_id}/caregivers/{cg['id']}",
        headers=h_owner,
        json={"can_view_health": True},
    )
    assert (
        client.get(f"/api/v1/pets/{pet_id}/medical-documents", headers=h_sitter).status_code == 200
    )
    assert (
        client.get(
            f"/api/v1/pets/{pet_id}/medical-documents/{pdf_doc['id']}/download",
            headers=h_sitter,
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/pets/{pet_id}/medical-documents",
            headers=h_sitter,
            files={"file": ("s.pdf", PDF_BYTES, "application/pdf")},
            data={"category": "OTHER", "title": "Unauthorized Upload"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/pets/{pet_id}/medical-events",
            headers=h_sitter,
            json={
                "event_category": "CONDITION",
                "title": "Unauthorized Event",
                "event_date": date.today().isoformat(),
            },
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/pets/{pet_id}/medical-documents/{pdf_doc['id']}", headers=h_sitter
        ).status_code
        == 403
    )
    # Only owner may view healthcare access logs.
    assert (
        client.get(f"/api/v1/pets/{pet_id}/healthcare-access-logs", headers=h_sitter).status_code
        == 403
    )

    # Public QR scan NEVER leaks private medical events or documents.
    tag = client.post(
        f"/api/v1/pets/{pet_id}/qr-tags",
        headers=h_owner,
        json={"label": "Collar Tag"},
    ).json()
    pub = client.get(f"/api/v1/public/pets/{tag['public_token']}")
    assert pub.status_code == 200
    assert "Annual Blood Panel" not in pub.text
    assert "Chicken Protein Sensitivity" not in pub.text
    assert "blood_panel.pdf" not in pub.text

    # Archive document & event -> removed from active lists and recorded in audit log.
    assert (
        client.delete(
            f"/api/v1/pets/{pet_id}/medical-documents/{png_resp.json()['id']}", headers=h_owner
        ).status_code
        == 200
    )
    assert (
        client.delete(
            f"/api/v1/pets/{pet_id}/medical-events/{ev['id']}", headers=h_owner
        ).status_code
        == 200
    )
    assert len(client.get(f"/api/v1/pets/{pet_id}/medical-documents", headers=h_owner).json()) == 2
    assert len(client.get(f"/api/v1/pets/{pet_id}/medical-events", headers=h_owner).json()) == 0

    logs = client.get(f"/api/v1/pets/{pet_id}/healthcare-access-logs", headers=h_owner).json()
    actions = {entry["action"] for entry in logs}
    assert {
        "DOC_UPLOADED",
        "DOC_SIGNED_URL_ISSUED",
        "DOC_DOWNLOADED",
        "EVENT_CREATED",
        "DOC_ARCHIVED",
        "EVENT_ARCHIVED",
    }.issubset(actions)


def test_ownership_transfer_hides_prior_medical_docs_and_events(
    client: TestClient, db_session: Session
):
    prev_owner = _make_user(db_session, "med-prev@pawback.in")
    new_owner = _make_user(db_session, "med-new@pawback.in")
    h_prev = _login(client, prev_owner.email)
    h_new = _login(client, new_owner.email)

    pet = client.post(
        "/api/v1/pets",
        headers=h_prev,
        json={"name": "Coco", "species": "DOG", "breed": "Beagle"},
    ).json()
    pet_id = pet["id"]

    doc = client.post(
        f"/api/v1/pets/{pet_id}/medical-documents",
        headers=h_prev,
        files={"file": ("prior.pdf", PDF_BYTES, "application/pdf")},
        data={"category": "DIAGNOSTIC_REPORT", "title": "Prior Owner Report"},
    )
    assert doc.status_code == 201
    doc_id = doc.json()["id"]

    ev = client.post(
        f"/api/v1/pets/{pet_id}/medical-events",
        headers=h_prev,
        json={
            "event_category": "SURGERY",
            "title": "Prior Owner Surgery",
            "event_date": (date.today() - timedelta(days=5)).isoformat(),
        },
    )
    assert ev.status_code == 201

    transfer = client.post(
        f"/api/v1/pets/{pet_id}/transfers",
        headers=h_prev,
        json={
            "to_email": new_owner.email,
            "include_health_history": False,
            "revoke_existing_caregivers": True,
        },
    )
    assert transfer.status_code == 201
    accepted = client.post(
        f"/api/v1/ownership-transfers/{transfer.json()['id']}/accept",
        headers=h_new,
    )
    assert accepted.status_code == 200

    # New owner cannot see prior owner's documents, download them, or see prior events.
    assert client.get(f"/api/v1/pets/{pet_id}/medical-documents", headers=h_new).json() == []
    assert client.get(f"/api/v1/pets/{pet_id}/medical-events", headers=h_new).json() == []
    assert (
        client.get(
            f"/api/v1/pets/{pet_id}/medical-documents/{doc_id}/download", headers=h_new
        ).status_code
        == 404
    )
    ov = client.get(f"/api/v1/pets/{pet_id}/health/overview", headers=h_new).json()
    assert not any(i["title"] == "Prior Owner Report" for i in ov["recent_timeline"])
    assert not any(i["title"] == "Prior Owner Surgery" for i in ov["recent_timeline"])
