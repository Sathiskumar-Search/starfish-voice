"""Application settings, read from environment variables (see docs/ENVIRONMENT_VARIABLES.md)."""

from enum import StrEnum
from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Environment(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    STAGING = "staging"
    PRODUCTION = "production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "StarFish AI OS API"
    environment: Environment = Environment.DEVELOPMENT
    log_level: str = "INFO"

    # CORS: comma separated list of allowed browser origins.
    cors_origins: str = "http://localhost:3000"

    # Database (authoritative business store). Used from Milestone 2.
    database_url: str | None = None

    # Supabase Auth. Either the legacy HS256 secret or the project URL (JWKS) is required
    # outside development bypass mode.
    supabase_url: str | None = None
    supabase_jwt_secret: str | None = Field(default=None, repr=False)
    supabase_jwt_audience: str = "authenticated"

    # Development only: accept requests without a token as a fixed demo CEO principal.
    # Refused at startup in staging and production.
    auth_dev_bypass: bool = False

    # Global AI kill switch. When true, no agent run may start. Human access is unaffected.
    ai_kill_switch: bool = False

    # Simple per-client rate limit (requests per window). In-process only; use the
    # gateway or Redis based limiter when running more than one API replica.
    rate_limit_requests: int = 120
    rate_limit_window_seconds: int = 60

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def auth_configured(self) -> bool:
        return bool(self.supabase_jwt_secret or self.supabase_url)

    @model_validator(mode="after")
    def _guard_unsafe_production_settings(self) -> "Settings":
        hardened = self.environment in (Environment.STAGING, Environment.PRODUCTION)
        if hardened and self.auth_dev_bypass:
            raise ValueError("AUTH_DEV_BYPASS must be false in staging and production")
        if hardened and not self.auth_configured:
            raise ValueError(
                "SUPABASE_URL or SUPABASE_JWT_SECRET is required in staging and production"
            )
        if hardened and "*" in self.cors_origin_list:
            raise ValueError("CORS_ORIGINS may not contain '*' in staging and production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
