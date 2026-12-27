from fastapi.testclient import TestClient

from tests.conftest import InMemoryEmailProvider


def _register(client: TestClient, email: str) -> str:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Recovery Owner",
            "email": email,
            "phone": "9876543210",
            "password": "SafePassword1",
            "confirm_password": "SafePassword1",
            "accepted_terms": True,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["access_token"]


def test_full_recovery_workflow_lost_scans_reports_notifications_and_isolation(
    client: TestClient,
    email_sink: InMemoryEmailProvider,
):
    token_a = _register(client, "rec-a@example.com")
    token_b = _register(client, "rec-b@example.com")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    pet_id = client.post(
        "/api/v1/pets",
        json={"name": "Buddy", "species": "DOG", "breed": "Golden Retriever"},
        headers=headers_a,
    ).json()["id"]
    public_token = client.post(
        f"/api/v1/pets/{pet_id}/qr-tags",
        json={"label": "Main Tag"},
        headers=headers_a,
    ).json()["public_token"]

    email_sink.sent.clear()

    # Scan while ACTIVE records event, deduplicates same session, does NOT email missing alert
    s1 = client.post(
        f"/api/v1/public/pets/{public_token}/scan",
        json={"anonymous_session_id": "sess-1"},
    )
    assert s1.status_code == 202 and s1.json()["recorded"] is True
    s1_dup = client.post(
        f"/api/v1/public/pets/{public_token}/scan",
        json={"anonymous_session_id": "sess-1"},
    )
    assert s1_dup.status_code == 202 and s1_dup.json()["deduplicated"] is True
    assert not any("scanned" in e.subject.lower() for e in email_sink.sent)

    # Activate Lost Mode -> status MISSING + history + owner email confirmation
    lost = client.post(
        f"/api/v1/pets/{pet_id}/lost",
        json={
            "note": "Slipped leash near Indiranagar park",
            "missing_pet_instructions": "Please hold gently and call immediately.",
        },
        headers=headers_a,
    )
    assert lost.status_code == 200
    assert lost.json()["status"] == "MISSING"
    assert any("Lost Mode" in e.subject for e in email_sink.sent)

    # Scan while MISSING triggers owner email alert
    s2 = client.post(
        f"/api/v1/public/pets/{public_token}/scan",
        json={"anonymous_session_id": "sess-2"},
    )
    assert s2.status_code == 202 and s2.json()["recorded"] is True
    assert any("scanned" in e.subject.lower() for e in email_sink.sent)

    # Contact click tracked separately from scans
    c_evt = client.post(
        f"/api/v1/public/pets/{public_token}/contact-event",
        json={"event_type": "WHATSAPP_CLICK", "anonymous_session_id": "sess-2"},
    )
    assert c_evt.status_code == 202 and c_evt.json()["recorded"] is True

    # Coordinates without explicit location_consent MUST be rejected
    bad_geo = client.post(
        f"/api/v1/public/pets/{public_token}/found-reports",
        json={
            "finder_name": "Kiran",
            "finder_phone": "9811122233",
            "message": "I saw Buddy near the metro station.",
            "latitude": 12.9716,
            "longitude": 77.5946,
            "location_consent": False,
            "contact_consent": True,
        },
    )
    assert bad_geo.status_code == 422

    # Valid found report with location consent -> saved + owner notified
    rep_resp = client.post(
        f"/api/v1/public/pets/{public_token}/found-reports",
        json={
            "finder_name": "Kiran Rao",
            "finder_phone": "9811122233",
            "finder_email": "kiran@example.com",
            "message": "Safe with me near CMH Road coffee shop.",
            "location_description": "Opposite Indiranagar Metro Gate 2",
            "latitude": 12.9784,
            "longitude": 77.6408,
            "location_consent": True,
            "contact_consent": True,
        },
    )
    assert rep_resp.status_code == 201, rep_resp.text
    report_id = rep_resp.json()["report_id"]
    assert any("found-pet report" in e.subject.lower() for e in email_sink.sent)

    # Owner B CANNOT read scans or found reports for Owner A's pet
    assert client.get(f"/api/v1/pets/{pet_id}/scans", headers=headers_b).status_code == 403
    assert (
        client.get(f"/api/v1/pets/{pet_id}/recovery-reports", headers=headers_b).status_code == 403
    )

    # Owner A reads scan summary (2 scans separated from 1 WhatsApp click) & history
    scans = client.get(f"/api/v1/pets/{pet_id}/scans", headers=headers_a).json()
    assert scans["total_scans"] == 2
    assert scans["whatsapp_clicks"] == 1
    assert scans["call_clicks"] == 0
    assert len(scans["lost_status_history"]) == 1

    # Owner A views report & marks RESOLVED
    reports = client.get(f"/api/v1/pets/{pet_id}/recovery-reports", headers=headers_a).json()
    assert len(reports) == 1
    assert reports[0]["finder_phone"] == "+919811122233"
    assert float(reports[0]["latitude"]) == 12.9784

    upd = client.patch(
        f"/api/v1/pets/{pet_id}/recovery-reports/{report_id}",
        json={"status": "RESOLVED"},
        headers=headers_a,
    )
    assert upd.status_code == 200 and upd.json()["status"] == "RESOLVED"

    # Dashboard KPIs reflect real DB counts
    summary = client.get("/api/v1/dashboard/summary", headers=headers_a).json()
    assert summary["missing_pets"] == 1
    assert summary["total_scans"] == 2
    assert summary["open_found_reports"] == 0  # resolved report is no longer open

    # Mark pet RECOVERED -> status updated + history appended + owner email
    rec = client.post(
        f"/api/v1/pets/{pet_id}/recovered",
        json={"note": "Reunited safely!"},
        headers=headers_a,
    )
    assert rec.status_code == 200 and rec.json()["status"] == "RECOVERED"
    assert any("Recovered" in e.subject for e in email_sink.sent)
    assert (
        len(
            client.get(f"/api/v1/pets/{pet_id}/scans", headers=headers_a).json()[
                "lost_status_history"
            ]
        )
        == 2
    )
