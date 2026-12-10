def test_health_is_public(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert len(r.headers["X-Request-ID"]) >= 8


def test_readiness_reports_missing_database(client):
    body = client.get("/api/v1/health/ready").json()
    checks = {c["name"]: c["status"] for c in body["checks"]}
    assert checks == {"auth": "ok", "database": "not_configured"}
    assert body["status"] == "degraded"


def test_request_id_is_echoed_when_valid(client):
    r = client.get("/api/v1/health", headers={"X-Request-ID": "abcdef123456"})
    assert r.headers["X-Request-ID"] == "abcdef123456"


def test_unknown_route_uses_error_envelope(client):
    r = client.get("/api/v1/does-not-exist")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "http_error"
