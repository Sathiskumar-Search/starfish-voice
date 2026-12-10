import { TriangleAlert } from "lucide-react";

import { Card, CardHeader } from "@/components/ui/card";
import type { RiskItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function RiskList({ risks }: { risks: RiskItem[] }) {
  return (
    <Card className="w-full xl:w-[300px] xl:shrink-0">
      <CardHeader title="Critical risks" description="Flagged by AI monitors" />
      {risks.length === 0 ? (
        <p className="text-[13px] text-ink-3">No open risks in your scope.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {risks.map((r) => (
            <li key={r.title} className="flex gap-2.5">
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-sm",
                  r.severity === "critical" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
                )}
              >
                <TriangleAlert className="size-[15px]" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-medium">{r.title}</div>
                <div className="text-xs text-ink-3">{r.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
