from fastapi.testclient import TestClient

from tests.conftest import InMemoryEmailProvider


def _register_owner(
    client: TestClient, email: str = "owner@example.com", password: str = "SafePass123"
):
    return client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Rohan Sharma",
            "email": email,
            "phone": "9876543210",
            "password": password,
            "confirm_password": password,
            "accepted_terms": True,
        },
    )


def test_register_login_me_refresh_rotation_and_logout(
    client: TestClient, email_sink: InMemoryEmailProvider
):
    # Register
    reg = _register_owner(client)
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert data["user"]["email"] == "owner@example.com"
    assert data["user"]["phone"] == "+919876543210"
    assert data["user"]["role"] == "OWNER"
    assert data["user"]["email_verified"] is False
    assert "pawback_refresh" in client.cookies

    access_token = data["access_token"]
    csrf_token = data["csrf_token"]
    old_refresh = client.cookies.get("pawback_refresh")

    # Duplicate email prevented (case-insensitive)
    dup = _register_owner(client, email="OWNER@example.com")
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"

    # GET /auth/me works with Bearer token
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "owner@example.com"

    # Email verification token was sent and works
    verify_token = email_sink.extract_token("owner@example.com")
    assert verify_token is not None
    ver = client.post("/api/v1/auth/verify-email", json={"token": verify_token})
    assert ver.status_code == 200
    assert ver.json()["email_verified"] is True

    # Refresh without CSRF header rejected
    bad_csrf = client.post("/api/v1/auth/refresh")
    assert bad_csrf.status_code == 403
    assert bad_csrf.json()["error"]["code"] == "CSRF_INVALID"

    # Refresh with CSRF rotates token
    ref = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf_token})
    assert ref.status_code == 200
    assert ref.json()["access_token"] != access_token
    new_refresh = client.cookies.get("pawback_refresh")
    assert new_refresh != old_refresh

    # Reusing the old revoked refresh token triggers family revocation & clears cookies
    client.cookies.set(
        "pawback_refresh",
        old_refresh,
        domain="testserver.local",
        path="/api/v1/auth",
    )
    reused = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf_token})
    assert reused.status_code == 401
    assert reused.json()["error"]["code"] == "REFRESH_REUSED"
    assert "pawback_refresh" not in client.cookies

    # Login again & logout cleanly
    login = client.post(
        "/api/v1/auth/login", json={"email": "owner@example.com", "password": "SafePass123"}
    )
    assert login.status_code == 200
    login_csrf = login.json()["csrf_token"]
    out = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": login_csrf})
    assert out.status_code == 200
    assert "pawback_refresh" not in client.cookies


def test_account_lockout_after_repeated_failures(client: TestClient):
    assert _register_owner(client, email="lock@example.com").status_code == 201
    for _ in range(4):
        r = client.post(
            "/api/v1/auth/login", json={"email": "lock@example.com", "password": "WrongPassword1"}
        )
        assert r.status_code == 401

    locked = client.post(
        "/api/v1/auth/login", json={"email": "lock@example.com", "password": "WrongPassword1"}
    )
    assert locked.status_code == 423
    assert locked.json()["error"]["code"] == "ACCOUNT_LOCKED"


def test_password_reset_flow_and_session_invalidation(
    client: TestClient, email_sink: InMemoryEmailProvider
):
    assert (
        _register_owner(client, email="reset@example.com", password="OldPassword1").status_code
        == 201
    )
    email_sink.sent.clear()

    # Forgot password always returns 200 even for unknown emails
    unknown = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    assert unknown.status_code == 200

    req = client.post("/api/v1/auth/forgot-password", json={"email": "reset@example.com"})
    assert req.status_code == 200

    reset_token = email_sink.extract_token("reset@example.com")
    assert reset_token is not None

    done = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": reset_token,
            "new_password": "NewPassword2",
            "confirm_password": "NewPassword2",
        },
    )
    assert done.status_code == 200

    old_login = client.post(
        "/api/v1/auth/login", json={"email": "reset@example.com", "password": "OldPassword1"}
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/v1/auth/login", json={"email": "reset@example.com", "password": "NewPassword2"}
    )
    assert new_login.status_code == 200
