"""Clearly labelled demo dataset for the Milestone 1 dashboard.

Nothing here is StarFish operational data. Every response built from it carries
data_source="demo" and a visible notice. Milestone 2 replaces this with database queries.
"""

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass(frozen=True)
class DemoBranch:
    id: str
    name: str
    departments: int
    production_pct: int
    sales_mtd_inr: int
    open_tasks: int
    health: str
    agents_active: int
    agents_total: int
    work_orders_on_track: int
    work_orders_total: int
    pipeline_inr: int


DEMO_BRANCHES: tuple[DemoBranch, ...] = (
    DemoBranch(
        "demo-branch-01",
        "Branch 01 · Demo",
        6,
        92,
        6_820_000,
        31,
        "healthy",
        10,
        11,
        5,
        5,
        6_100_000,
    ),
    DemoBranch(
        "demo-branch-02", "Branch 02 · Demo", 5, 78, 4_150_000, 48, "watch", 8, 10, 4, 5, 4_400_000
    ),
    DemoBranch(
        "demo-branch-03", "Branch 03 · Demo", 4, 64, 2_980_000, 57, "delayed", 7, 9, 2, 5, 3_300_000
    ),
    DemoBranch(
        "demo-branch-04", "Branch 04 · Demo", 5, 88, 5_210_000, 22, "healthy", 9, 9, 4, 4, 5_800_000
    ),
    DemoBranch(
        "demo-branch-05", "Branch 05 · Demo", 3, 81, 4_760_000, 35, "healthy", 8, 9, 3, 4, 4_400_000
    ),
)

DEMO_APPROVALS: tuple[dict[str, str], ...] = (
    {
        "id": "demo-apr-001",
        "title": "Purchase order · Stainless steel drums",
        "requested_by": "AI Purchase Manager · Level 2",
        "branch_id": "demo-branch-02",
        "amount_display": "₹ 8.4 L",
        "kind": "purchase_order",
    },
    {
        "id": "demo-apr-002",
        "title": "Release production order PO-1182",
        "requested_by": "AI Production Manager",
        "branch_id": "demo-branch-01",
        "amount_display": "12 units",
        "kind": "production_release",
    },
    {
        "id": "demo-apr-003",
        "title": "Customer quotation · 3 washer extractors",
        "requested_by": "AI Sales Manager",
        "branch_id": "demo-branch-04",
        "amount_display": "₹ 21.6 L",
        "kind": "customer_quotation",
    },
    {
        "id": "demo-apr-004",
        "title": "Purchase order · Control panels",
        "requested_by": "AI Purchase Manager · Level 1",
        "branch_id": "demo-branch-03",
        "amount_display": "₹ 3.1 L",
        "kind": "purchase_order",
    },
)

DEMO_RISKS: tuple[dict[str, str | None], ...] = (
    {
        "title": "QC rework rate rising",
        "detail": "Quality · 3 inspections this week",
        "severity": "critical",
        "branch_id": "demo-branch-03",
    },
    {
        "title": "Overdue service tickets",
        "detail": "Service · 4 tickets past SLA",
        "severity": "high",
        "branch_id": "demo-branch-02",
    },
    {
        "title": "Agent failure spike",
        "detail": "Invoice Extraction Agent · 3 retries",
        "severity": "medium",
        "branch_id": None,
    },
)

DEMO_BRIEFING: tuple[dict[str, str], ...] = (
    {
        "kind": "fact",
        "text": "Branch 03 has 3 work orders past their planned finish date.",
        "source": "production_orders · demo",
    },
    {
        "kind": "risk",
        "text": "Two components fall below reorder level within 6 days at the current issue rate.",
        "source": "stock_balances · demo",
    },
    {
        "kind": "recommendation",
        "text": "Move 2 assembly technicians from Branch 01 to Branch 03 this week. Needs your approval.",
        "source": "Proposed task · not executed",
    },
)

DEMO_AI_BUDGET_INR = 50_000


def demo_daily_cost(today: date) -> list[tuple[date, int]]:
    pattern = (1_200, 1_750, 1_520, 2_080, 2_440, 1_910, 2_800, 2_310, 1_600, 2_810)
    start = today - timedelta(days=len(pattern) - 1)
    return [(start + timedelta(days=i), v) for i, v in enumerate(pattern)]
