from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

Tone = Literal["success", "warning", "danger", "info", "neutral", "ai"]


class Kpi(BaseModel):
    key: str
    label: str
    value: str
    delta: str
    caption: str
    tone: Tone


class BranchRow(BaseModel):
    id: str
    name: str
    manager: str
    departments: int
    production_pct: int
    sales_mtd_inr: int
    open_tasks: int
    health: Literal["healthy", "watch", "delayed"]


class Insight(BaseModel):
    kind: Literal["fact", "risk", "recommendation"]
    text: str
    source: str


class ApprovalItem(BaseModel):
    id: str
    title: str
    requested_by: str
    branch_id: str
    amount_display: str
    kind: Literal["purchase_order", "production_release", "customer_quotation", "other"]


class RiskItem(BaseModel):
    title: str
    detail: str
    severity: Literal["critical", "high", "medium"]
    branch_id: str | None


class CostPoint(BaseModel):
    day: date
    cost_inr: int


class AiCost(BaseModel):
    month_to_date_inr: int
    budget_inr: int
    daily: list[CostPoint]
    routing_note: str


class Scope(BaseModel):
    company_wide: bool
    branch_ids: list[str]


class DashboardSummary(BaseModel):
    data_source: Literal["demo", "live"]
    data_notice: str
    generated_at: datetime
    scope: Scope
    ai_execution_enabled: bool
    kpis: list[Kpi]
    branches: list[BranchRow]
    briefing: list[Insight]
    approvals: list[ApprovalItem]
    risks: list[RiskItem]
    ai_cost: AiCost
