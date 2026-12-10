from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.security import CurrentPrincipal
from app.schemas.system import AiStatusResponse

router = APIRouter(prefix="/system", tags=["system"])


@router.get("/ai-status", response_model=AiStatusResponse, summary="AI kill switch state")
def ai_status(
    _principal: CurrentPrincipal, settings: Annotated[Settings, Depends(get_settings)]
) -> AiStatusResponse:
    if settings.ai_kill_switch:
        return AiStatusResponse(ai_execution_enabled=False, reason="AI_KILL_SWITCH is on")
    return AiStatusResponse(ai_execution_enabled=True, reason="AI execution is allowed")
