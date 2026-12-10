"""Authentication: verifies Supabase access tokens and builds the request principal.

Trust rules:
- Roles and branch access are read only from `app_metadata`, which users cannot edit.
  `user_metadata` is user controlled and is never used for authorization.
- The frontend is never trusted for authorization; every endpoint checks the principal.
"""

from dataclasses import dataclass, field
from functools import lru_cache
from typing import Annotated, Any

import jwt
from fastapi import Depends, Request

from app.core.config import Environment, Settings, get_settings
from app.core.errors import ApiError
from app.core.permissions import Permission, Role, permissions_for

DEV_PRINCIPAL_ID = "00000000-0000-0000-0000-000000000001"


@dataclass(frozen=True)
class Principal:
    user_id: str
    email: str | None
    roles: list[Role]
    branch_ids: list[str]
    permissions: frozenset[Permission] = field(default_factory=frozenset)
    is_dev_bypass: bool = False

    @property
    def company_wide(self) -> bool:
        return Permission.COMPANY_VIEW_ALL_BRANCHES in self.permissions

    def can_access_branch(self, branch_id: str) -> bool:
        return self.company_wide or branch_id in self.branch_ids

    def has(self, permission: Permission) -> bool:
        return permission in self.permissions


def _parse_roles(raw: Any) -> list[Role]:
    if not isinstance(raw, list):
        return []
    valid = {r.value for r in Role}
    return [Role(r) for r in raw if isinstance(r, str) and r in valid]


def _parse_branch_ids(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    return [b for b in raw if isinstance(b, str) and b]


def principal_from_claims(claims: dict[str, Any]) -> Principal:
    meta = claims.get("app_metadata")
    meta = meta if isinstance(meta, dict) else {}
    roles = _parse_roles(meta.get("roles"))
    return Principal(
        user_id=str(claims["sub"]),
        email=claims.get("email"),
        roles=roles,
        branch_ids=_parse_branch_ids(meta.get("branch_ids")),
        permissions=permissions_for(roles),
    )


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=600)


def decode_token(token: str, settings: Settings) -> dict[str, Any]:
    options: Any = {"require": ["exp", "sub"]}
    issuer = f"{settings.supabase_url.rstrip('/')}/auth/v1" if settings.supabase_url else None
    try:
        if settings.supabase_jwt_secret:
            return jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience=settings.supabase_jwt_audience,
                issuer=issuer,
                options=options,
            )
        if settings.supabase_url:
            jwks_url = f"{issuer}/.well-known/jwks.json"
            signing_key = _jwks_client(jwks_url).get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256", "RS256"],
                audience=settings.supabase_jwt_audience,
                issuer=issuer,
                options=options,
            )
    except jwt.ExpiredSignatureError as exc:
        raise ApiError(401, "token_expired", "The access token has expired") from exc
    except jwt.PyJWTError as exc:
        raise ApiError(401, "invalid_token", "The access token is not valid") from exc
    raise ApiError(503, "auth_not_configured", "Authentication is not configured on the server")


def _dev_principal() -> Principal:
    roles = [Role.CEO]
    return Principal(
        user_id=DEV_PRINCIPAL_ID,
        email="dev-ceo@localhost",
        roles=roles,
        branch_ids=[],
        permissions=permissions_for(roles),
        is_dev_bypass=True,
    )


def get_current_principal(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> Principal:
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() == "bearer" and token:
        principal = principal_from_claims(decode_token(token, settings))
    elif settings.auth_dev_bypass and settings.environment == Environment.DEVELOPMENT:
        principal = _dev_principal()
    else:
        raise ApiError(401, "not_authenticated", "Sign in to continue")
    request.state.principal_id = principal.user_id
    return principal


CurrentPrincipal = Annotated[Principal, Depends(get_current_principal)]


def require_permission(permission: Permission) -> Any:
    def _check(principal: CurrentPrincipal) -> Principal:
        if not principal.has(permission):
            raise ApiError(403, "forbidden", f"Missing permission {permission.value}")
        return principal

    return Depends(_check)
