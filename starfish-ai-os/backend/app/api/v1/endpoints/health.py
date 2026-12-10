from typing import Annotated

from fastapi import APIRouter, Depends

from app import __version__
from app.core.config import Settings, get_settings
from app.schemas.system import HealthResponse, ReadinessCheck, ReadinessResponse

router = APIRouter(prefix="/health", tags=["system"])


@router.get("", response_model=HealthResponse, summary="Liveness probe")
def health() -> HealthResponse:
    return HealthResponse(status="ok", service="starfish-ai-os-api", version=__version__)


@router.get("/ready", response_model=ReadinessResponse, summary="Readiness probe")
def ready(s: Annotated[Settings, Depends(get_settings)]) -> ReadinessResponse:
    checks = [
        ReadinessCheck(
            name="auth",
            status="ok" if s.auth_configured else "not_configured",
            detail=None if s.auth_configured else "Set SUPABASE_URL or SUPABASE_JWT_SECRET",
        ),
        ReadinessCheck(
            name="database",
            status="ok" if s.database_url else "not_configured",
            detail=None if s.database_url else "DATABASE_URL is used from Milestone 2",
        ),
    ]
    degraded = any(c.status != "ok" for c in checks)
    return ReadinessResponse(status="degraded" if degraded else "ready", checks=checks)
