import { Factory, FileText, type LucideIcon, Package, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { ApprovalItem } from "@/lib/api/types";

const ICON: Record<ApprovalItem["kind"], LucideIcon> = {
  purchase_order: Package,
  production_release: Factory,
  customer_quotation: FileText,
  other: ShieldCheck,
};

export function ApprovalQueue({ approvals }: { approvals: ApprovalItem[] }) {
  return (
    <Card className="min-w-0 flex-1">
      <CardHeader
        title="Approval queue"
        description="Restricted actions waiting for a human decision"
        action={
          <Link href="/approvals" className={buttonVariants({ variant: "ghost" })}>
            Review all
          </Link>
        }
      />
      {approvals.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-ink-3">Nothing is waiting for you.</p>
      ) : (
        <ul>
          {approvals.map((a) => {
            const Icon = ICON[a.kind];
            return (
              <li key={a.id} className="flex items-center gap-3 border-t border-line py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-soft text-ink">
                  <Icon className="size-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{a.title}</div>
                  <div className="truncate text-xs text-ink-3">{a.requested_by}</div>
                </div>
                <span className="tabular font-mono text-xs">{a.amount_display}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
