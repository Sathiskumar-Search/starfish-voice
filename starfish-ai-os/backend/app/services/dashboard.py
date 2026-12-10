"""CEO Command Centre summary, filtered to the branches the principal may see."""

from datetime import UTC, datetime

from app.core.security import Principal
from app.schemas.dashboard import (
    AiCost,
    ApprovalItem,
    BranchRow,
    CostPoint,
    DashboardSummary,
    Insight,
    Kpi,
    RiskItem,
    Scope,
)
from app.services import demo_data

DEMO_NOTICE = (
    "Demo data. These figures are samples, not StarFish company records. "
    "Live figures arrive when the database modules are connected (Milestone 2)."
)


def _lakh_crore(inr: int) -> str:
    if inr >= 10_000_000:
        return f"₹ {inr / 10_000_000:.1f} Cr"
    return f"₹ {inr / 100_000:.1f} L"


def build_summary(principal: Principal, ai_execution_enabled: bool) -> DashboardSummary:
    now = datetime.now(UTC)
    branches = [b for b in demo_data.DEMO_BRANCHES if principal.can_access_branch(b.id)]
    visible = {b.id for b in branches}
    approvals = [a for a in demo_data.DEMO_APPROVALS if a["branch_id"] in visible]
    # Company level risks (branch_id None) are only shown to company wide roles.
    risks = [
        r
        for r in demo_data.DEMO_RISKS
        if (r["branch_id"] in visible) or (r["branch_id"] is None and principal.company_wide)
    ]
    briefing = demo_data.DEMO_BRIEFING if principal.company_wide else ()

    agents_active = sum(b.agents_active for b in branches)
    agents_total = sum(b.agents_total for b in branches)
    wo_ok = sum(b.work_orders_on_track for b in branches)
    wo_total = sum(b.work_orders_total for b in branches)
    pipeline = sum(b.pipeline_inr for b in branches)
    high_value = sum(1 for a in approvals if a["kind"] in ("purchase_order", "customer_quotation"))

    kpis = [
        Kpi(
            key="pending_approvals",
            label="Pending approvals",
            value=str(len(approvals)),
            delta=f"{high_value} commercial",
            caption="awaiting a decision",
            tone="warning" if approvals else "success",
        ),
        Kpi(
            key="active_agents",
            label="Active AI agents",
            value=f"{agents_active} / {agents_total}",
            delta=f"{agents_total - agents_active} paused",
            caption="by admin",
            tone="neutral",
        ),
        Kpi(
            key="production_on_track",
            label="Production on track",
            value=f"{wo_ok} / {wo_total}",
            delta=f"{wo_total - wo_ok} delayed",
            caption="work orders",
            tone="warning" if wo_total - wo_ok else "success",
        ),
        Kpi(
            key="open_pipeline",
            label="Open pipeline",
            value=_lakh_crore(pipeline),
            delta="+12.5%",
            caption="vs last 30 days",
            tone="success",
        ),
    ]
    daily = demo_data.demo_daily_cost(now.date())
    return DashboardSummary(
        data_source="demo",
        data_notice=DEMO_NOTICE,
        generated_at=now,
        scope=Scope(company_wide=principal.company_wide, branch_ids=sorted(visible)),
        ai_execution_enabled=ai_execution_enabled,
        kpis=kpis,
        branches=[
            BranchRow(
                id=b.id,
                name=b.name,
                manager=f"AI Branch Manager · {b.departments} depts",
                departments=b.departments,
                production_pct=b.production_pct,
                sales_mtd_inr=b.sales_mtd_inr,
                open_tasks=b.open_tasks,
                health=b.health,
            )
            for b in branches
        ],
        briefing=[Insight.model_validate(i) for i in briefing],
        approvals=[ApprovalItem.model_validate(a) for a in approvals],
        risks=[RiskItem.model_validate(r) for r in risks],
        ai_cost=AiCost(
            month_to_date_inr=sum(v for _, v in daily) if principal.company_wide else 0,
            budget_inr=demo_data.DEMO_AI_BUDGET_INR,
            daily=[CostPoint(day=d, cost_inr=v) for d, v in daily]
            if principal.company_wide
            else [],
            routing_note="Routing: low-cost model for triage, high-capability model for planning",
        ),
    )
