import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AiBriefing } from "@/components/dashboard/ai-briefing";
import { AiCostCard } from "@/components/dashboard/ai-cost-card";
import { ApiErrorPanel } from "@/components/dashboard/api-error";
import { ApprovalQueue } from "@/components/dashboard/approval-queue";
import { BranchTable } from "@/components/dashboard/branch-table";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { RiskList } from "@/components/dashboard/risk-list";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet } from "@/lib/api/server";
import type { DashboardSummary } from "@/lib/api/types";

export const metadata: Metadata = { title: "CEO Command Centre" };

async function CommandCentreData() {
  const res = await apiGet<DashboardSummary>("/dashboard/summary");
  if (!res.ok) return <ApiErrorPanel error={res.error} />;
  const d = res.data;
  const demo = d.data_source === "demo";

  return (
    <>
      {demo ? (
        <div className="flex items-start gap-3 rounded-md border border-brand/40 bg-brand-soft px-4 py-3 text-[13px] text-brand-ink">
          <Badge tone="brand" dot={false} className="bg-brand text-ink">DEMO</Badge>
          <span>{d.data_notice}</span>
        </div>
      ) : null}

      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {d.kpis.map((k) => (
          <KpiCard key={k.key} kpi={k} />
        ))}
      </section>

      <div className="flex flex-col gap-4 xl:flex-row">
        <BranchTable branches={d.branches} demo={demo} />
        <AiBriefing insights={d.briefing} generatedAt={d.generated_at} />
      </div>

      <div className="flex flex-col gap-4 xl:flex-row">
        <ApprovalQueue approvals={d.approvals} />
        <RiskList risks={d.risks} />
        <AiCostCard cost={d.ai_cost} />
      </div>
    </>
  );
}

function CommandCentreSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[134px] rounded-lg" />
        ))}
      </div>
      <div className="flex flex-col gap-4 xl:flex-row">
        <Skeleton className="h-[440px] flex-1 rounded-lg" />
        <Skeleton className="h-[440px] rounded-lg xl:w-[400px]" />
      </div>
    </div>
  );
}

async function Today() {
  "use cache";
  // Date line only; cached so it ships with the static shell.
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default function CommandCentrePage() {
  return (
    <>
      <header className="flex flex-col gap-4 md:flex-row md:items-end">
        <div className="flex-1">
          <p className="eyebrow">
            CEO Command Centre ·{" "}
            <Suspense fallback={null}>
              <Today />
            </Suspense>
          </p>
          <h1 className="mt-1.5 text-[32px] leading-10 font-semibold tracking-tight">Here is the company today.</h1>
          <p className="mt-1.5 text-sm text-ink-2">
            Live view across every branch, department and AI agent. Facts link to their source records.
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="secondary" disabled title="Reports arrive in Milestone 4">
            Export daily report
          </Button>
          <Link href="/ai-ceo" className={buttonVariants({ variant: "dark" })}>
            Ask the AI CEO
          </Link>
        </div>
      </header>
      <Suspense fallback={<CommandCentreSkeleton />}>
        <CommandCentreData />
      </Suspense>
    </>
  );
}
