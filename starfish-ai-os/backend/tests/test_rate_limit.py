from app.core.middleware import SlidingWindowLimiter
from tests.conftest import bearer, make_token


def test_limiter_window():
    limiter = SlidingWindowLimiter(limit=2, window_seconds=10)
    assert limiter.allow("a", now=0)[0]
    assert limiter.allow("a", now=1)[0]
    allowed, retry = limiter.allow("a", now=2)
    assert not allowed and retry >= 1
    assert limiter.allow("b", now=2)[0]  # separate key
    assert limiter.allow("a", now=11)[0]  # window moved


def test_api_returns_429_with_retry_after(client_factory):
    c = client_factory(rate_limit_requests=2)
    headers = bearer(make_token(["ceo"]))
    assert c.get("/api/v1/auth/me", headers=headers).status_code == 200
    assert c.get("/api/v1/auth/me", headers=headers).status_code == 200
    r = c.get("/api/v1/auth/me", headers=headers)
    assert r.status_code == 429
    assert r.json()["error"]["code"] == "rate_limited"
    assert int(r.headers["Retry-After"]) >= 1


def test_health_is_exempt_from_rate_limit(client_factory):
    c = client_factory(rate_limit_requests=1)
    for _ in range(5):
        assert c.get("/api/v1/health").status_code == 200
