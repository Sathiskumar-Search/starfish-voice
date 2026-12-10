import pytest
from pydantic import ValidationError

from tests.conftest import bearer, make_settings, make_token


def test_me_requires_token(client):
    r = client.get("/api/v1/auth/me")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "not_authenticated"
    assert r.headers["WWW-Authenticate"] == "Bearer"


def test_me_with_valid_token(client):
    token = make_token(["branch_manager"], ["demo-branch-02"])
    body = client.get("/api/v1/auth/me", headers=bearer(token)).json()
    assert body["roles"] == ["branch_manager"]
    assert body["branch_ids"] == ["demo-branch-02"]
    assert body["company_wide"] is False
    assert "approvals:decide" in body["permissions"]
    assert body["dev_bypass"] is False


@pytest.mark.parametrize(
    "token",
    [
        make_token(["ceo"], secret="a-different-secret-that-is-long-enough-too"),
        make_token(["ceo"], exp_offset=-10),
        make_token(["ceo"], aud="anon"),
        make_token(["ceo"], iss="https://attacker.example/auth/v1"),
        "not-a-jwt",
    ],
    ids=["wrong-signature", "expired", "wrong-audience", "wrong-issuer", "garbage"],
)
def test_bad_tokens_are_rejected(client, token):
    r = client.get("/api/v1/auth/me", headers=bearer(token))
    assert r.status_code == 401


def test_alg_none_token_is_rejected(client):
    import jwt as pyjwt

    unsigned = pyjwt.encode(
        {"sub": "x", "exp": 9999999999, "aud": "authenticated"}, None, algorithm="none"
    )
    assert client.get("/api/v1/auth/me", headers=bearer(unsigned)).status_code == 401


def test_roles_in_user_metadata_are_ignored(client):
    """user_metadata is user editable, so it must never grant a role."""
    token = make_token([], [], user_metadata={"roles": ["ceo"], "branch_ids": ["demo-branch-01"]})
    body = client.get("/api/v1/auth/me", headers=bearer(token)).json()
    assert body["roles"] == []
    assert body["permissions"] == []


def test_unknown_roles_are_dropped(client):
    token = make_token(["ceo ", "superuser", "employee"])
    assert client.get("/api/v1/auth/me", headers=bearer(token)).json()["roles"] == ["employee"]


def test_dev_bypass_works_only_in_development(client_factory):
    dev = client_factory(environment="development", auth_dev_bypass=True)
    body = dev.get("/api/v1/auth/me").json()
    assert body["dev_bypass"] is True and body["roles"] == ["ceo"]

    test_env = client_factory(environment="test", auth_dev_bypass=True)
    assert test_env.get("/api/v1/auth/me").status_code == 401


@pytest.mark.parametrize("env", ["staging", "production"])
def test_dev_bypass_refused_at_startup_in_hardened_envs(env):
    with pytest.raises(ValidationError, match="AUTH_DEV_BYPASS"):
        make_settings(environment=env, auth_dev_bypass=True)


def test_production_requires_auth_configuration():
    with pytest.raises(ValidationError, match="SUPABASE_URL"):
        make_settings(environment="production", supabase_url=None, supabase_jwt_secret=None)


def test_production_disables_api_docs(client_factory):
    prod = client_factory(environment="production", cors_origins="https://os.example.com")
    assert prod.get("/api/docs").status_code == 404
    assert prod.get("/api/openapi.json").status_code == 404
