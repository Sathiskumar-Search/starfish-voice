import Link from "next/link";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { BranchRow } from "@/lib/api/types";
import { cn, formatInrCompact } from "@/lib/utils";

const HEALTH: Record<BranchRow["health"], { tone: BadgeTone; label: string; bar: string }> = {
  healthy: { tone: "success", label: "Healthy", bar: "bg-brand" },
  watch: { tone: "warning", label: "Watch", bar: "bg-warning" },
  delayed: { tone: "danger", label: "Delayed", bar: "bg-danger" },
};

export function BranchTable({ branches, demo }: { branches: BranchRow[]; demo: boolean }) {
  return (
    <Card className="min-w-0 flex-1">
      <CardHeader
        title="Branch performance"
        description={`Month to date · ${branches.length} ${branches.length === 1 ? "branch" : "branches"} · production, sales and open work`}
        action={
          <Link href="/branches" className={buttonVariants({ variant: "ghost" })}>
            View all branches
          </Link>
        }
      />
      {branches.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-ink-3">No branches are in your access scope.</p>
      ) : (
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[600px] text-left">
            <thead>
              <tr className="eyebrow">
                <th className="pb-2 font-semibold">Branch</th>
                <th className="w-[150px] pb-2 font-semibold">Production</th>
                <th className="w-[110px] pb-2 font-semibold">Sales MTD</th>
                <th className="w-[90px] pb-2 font-semibold">Open tasks</th>
                <th className="w-[100px] pb-2 font-semibold">Health</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((b) => {
                const h = HEALTH[b.health];
                return (
                  <tr key={b.id} className="border-t border-line">
                    <td className="py-3">
                      <div className="text-[13px] font-medium">{b.name}</div>
                      <div className="text-xs text-ink-3">{b.manager}</div>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-1.5 w-20 overflow-hidden rounded-full bg-subtle"
                          role="progressbar"
                          aria-valuenow={b.production_pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${b.name} production`}
                        >
                          <div className={cn("h-full rounded-full", h.bar)} style={{ width: `${b.production_pct}%` }} />
                        </div>
                        <span className="tabular font-mono text-xs text-ink-2">{b.production_pct}%</span>
                      </div>
                    </td>
                    <td className="tabular py-3 font-mono text-xs">{formatInrCompact(b.sales_mtd_inr)}</td>
                    <td className="tabular py-3 font-mono text-xs text-ink-2">{b.open_tasks}</td>
                    <td className="py-3">
                      <Badge tone={h.tone}>{h.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {demo ? (
        <p className="mt-auto text-[13px] text-ink-3">
          Branch names and figures here are demo values. The live app reads them from branch-scoped queries.
        </p>
      ) : null}
    </Card>
  );
}
