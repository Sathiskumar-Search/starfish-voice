import { Bot, Factory, type LucideIcon, ShieldCheck, TrendingUp } from "lucide-react";

import type { Kpi } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  pending_approvals: ShieldCheck,
  active_agents: Bot,
  production_on_track: Factory,
  open_pipeline: TrendingUp,
};

const DELTA_TONE: Record<Kpi["tone"], string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  neutral: "text-ink-2",
  ai: "text-ai",
};

export function KpiCard({ kpi }: { kpi: Kpi }) {
  const Icon = ICONS[kpi.key] ?? TrendingUp;
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface px-[18px] py-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="eyebrow flex-1">{kpi.label}</span>
        <span className="grid size-7 place-items-center rounded-sm bg-subtle text-ink-2">
          <Icon className="size-4" strokeWidth={1.75} />
        </span>
      </div>
      <div className="tabular text-[28px] leading-[34px] font-semibold tracking-tight">{kpi.value}</div>
      <div className="flex items-center gap-1.5 text-xs">
        <span className={cn("font-medium", DELTA_TONE[kpi.tone])}>{kpi.delta}</span>
        <span className="text-[13px] text-ink-3">{kpi.caption}</span>
      </div>
    </div>
  );
}
