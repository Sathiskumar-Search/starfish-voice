from pydantic import BaseModel


class MeResponse(BaseModel):
    user_id: str
    email: str | None
    roles: list[str]
    permissions: list[str]
    branch_ids: list[str]
    company_wide: bool
    dev_bypass: bool
