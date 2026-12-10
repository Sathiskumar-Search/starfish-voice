import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import type { DashboardSummary } from "@/lib/api/types";
import { formatInr } from "@/lib/utils";

import { AiCostChart } from "./ai-cost-chart";

export function AiCostCard({ cost }: { cost: DashboardSummary["ai_cost"] }) {
  const month = new Date().toLocaleDateString("en-IN", { month: "long" });
  const pct = cost.budget_inr ? Math.round((cost.month_to_date_inr / cost.budget_inr) * 100) : 0;
  return (
    <Card className="w-full xl:w-[300px] xl:shrink-0">
      <CardHeader title="AI cost consumption" description={`${month} · all agents`} />
      {cost.daily.length === 0 ? (
        <p className="text-[13px] text-ink-3">Company AI spend is visible to company-wide roles only.</p>
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <span className="tabular text-[28px] leading-[34px] font-semibold tracking-tight">{formatInr(cost.month_to_date_inr)}</span>
            <span className="text-[13px] text-ink-3">of {formatInr(cost.budget_inr)} · {pct}%</span>
          </div>
          <AiCostChart daily={cost.daily} />
          <Badge tone="ai" className="self-start whitespace-normal">{cost.routing_note}</Badge>
        </>
      )}
    </Card>
  );
}
