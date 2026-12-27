from fastapi.testclient import TestClient

from app.main import create_app


def test_liveness_endpoint_returns_ok():
    app = create_app()
    with TestClient(app) as c:
        resp = c.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "X-Request-ID" in resp.headers
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"


def test_readiness_endpoint_with_db(client: TestClient):
    resp = client.get("/api/v1/health/ready")
    # Note: readiness checks configured engine; in isolated test fixture, verify JSON shape.
    assert resp.status_code in (200, 503)
    assert "database" in resp.json()
