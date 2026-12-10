from fastapi import APIRouter

from app.core.security import CurrentPrincipal
from app.schemas.auth import MeResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=MeResponse, summary="The signed in principal and its access")
def me(principal: CurrentPrincipal) -> MeResponse:
    return MeResponse(
        user_id=principal.user_id,
        email=principal.email,
        roles=[r.value for r in principal.roles],
        permissions=sorted(p.value for p in principal.permissions),
        branch_ids=principal.branch_ids,
        company_wide=principal.company_wide,
        dev_bypass=principal.is_dev_bypass,
    )
