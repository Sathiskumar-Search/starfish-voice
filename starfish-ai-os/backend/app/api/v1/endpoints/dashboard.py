from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.permissions import Permission
from app.core.security import Principal, require_permission
from app.schemas.dashboard import DashboardSummary
from app.services.dashboard import build_summary

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get(
    "/summary",
    response_model=DashboardSummary,
    summary="CEO Command Centre summary, scoped to the caller's branches",
)
def summary(
    principal: Annotated[Principal, require_permission(Permission.DASHBOARD_VIEW)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> DashboardSummary:
    return build_summary(principal, ai_execution_enabled=not settings.ai_kill_switch)
