// Mirrors backend/app/schemas. Regenerate from /api/openapi.json when the API grows (Milestone 2).

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "ai";

export type Me = {
  user_id: string;
  email: string | null;
  roles: string[];
  permissions: string[];
  branch_ids: string[];
  company_wide: boolean;
  dev_bypass: boolean;
};

export type Kpi = { key: string; label: string; value: string; delta: string; caption: string; tone: Tone };

export type BranchRow = {
  id: string;
  name: string;
  manager: string;
  departments: number;
  production_pct: number;
  sales_mtd_inr: number;
  open_tasks: number;
  health: "healthy" | "watch" | "delayed";
};

export type Insight = { kind: "fact" | "risk" | "recommendation"; text: string; source: string };

export type ApprovalItem = {
  id: string;
  title: string;
  requested_by: string;
  branch_id: string;
  amount_display: string;
  kind: "purchase_order" | "production_release" | "customer_quotation" | "other";
};

export type RiskItem = { title: string; detail: string; severity: "critical" | "high" | "medium"; branch_id: string | null };

export type DashboardSummary = {
  data_source: "demo" | "live";
  data_notice: string;
  generated_at: string;
  scope: { company_wide: boolean; branch_ids: string[] };
  ai_execution_enabled: boolean;
  kpis: Kpi[];
  branches: BranchRow[];
  briefing: Insight[];
  approvals: ApprovalItem[];
  risks: RiskItem[];
  ai_cost: { month_to_date_inr: number; budget_inr: number; daily: { day: string; cost_inr: number }[]; routing_note: string };
};

export type ApiError = { status: number; code: string; message: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
