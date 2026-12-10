import time
from collections.abc import Callable, Iterator
from typing import Any

import jwt
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app

TEST_SECRET = "test-secret-that-is-long-enough-for-hs256-signing"
TEST_SUPABASE_URL = "https://example-project.supabase.co"
ISSUER = f"{TEST_SUPABASE_URL}/auth/v1"


def make_settings(**overrides: Any) -> Settings:
    base: dict[str, Any] = {
        "environment": "test",
        "supabase_url": TEST_SUPABASE_URL,
        "supabase_jwt_secret": TEST_SECRET,
        "auth_dev_bypass": False,
        "rate_limit_requests": 1000,
    }
    base.update(overrides)
    return Settings(_env_file=None, **base)  # type: ignore[call-arg]


def make_token(
    roles: list[str] | None = None,
    branch_ids: list[str] | None = None,
    *,
    secret: str = TEST_SECRET,
    exp_offset: int = 3600,
    user_metadata: dict[str, Any] | None = None,
    **extra: Any,
) -> str:
    now = int(time.time())
    claims: dict[str, Any] = {
        "sub": "11111111-2222-3333-4444-555555555555",
        "email": "person@example.com",
        "aud": "authenticated",
        "iss": ISSUER,
        "iat": now,
        "exp": now + exp_offset,
        "app_metadata": {"roles": roles or [], "branch_ids": branch_ids or []},
        "user_metadata": user_metadata or {},
    }
    claims.update(extra)
    return jwt.encode(claims, secret, algorithm="HS256")


@pytest.fixture
def client_factory() -> Iterator[Callable[..., TestClient]]:
    def _factory(**overrides: Any) -> TestClient:
        settings = make_settings(**overrides)
        app = create_app(settings)
        app.dependency_overrides[get_settings] = lambda: settings
        return TestClient(app)

    yield _factory


@pytest.fixture
def client(client_factory: Callable[..., TestClient]) -> TestClient:
    return client_factory()


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
