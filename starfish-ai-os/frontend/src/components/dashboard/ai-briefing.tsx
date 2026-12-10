import { Sparkles } from "lucide-react";
import Link from "next/link";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { Insight } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const KIND: Record<Insight["kind"], { tone: BadgeTone; label: string }> = {
  fact: { tone: "info", label: "Fact" },
  risk: { tone: "danger", label: "Risk" },
  recommendation: { tone: "ai", label: "Recommendation" },
};

export function AiBriefing({ insights, generatedAt }: { insights: Insight[]; generatedAt: string }) {
  const time = new Date(generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <Card tone="dark" className="w-full xl:w-[400px] xl:shrink-0">
      <CardHeader
        tone="dark"
        icon={<Sparkles className="size-5 text-brand" strokeWidth={1.75} />}
        title="AI CEO briefing"
        description={`Generated ${time} IST · facts cite their source`}
      />
      {insights.length === 0 ? (
        <p className="text-[13px] text-sidebar-text">The company-wide briefing is visible to company-wide roles only.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {insights.map((i) => (
            <li key={i.text} className="flex flex-col gap-2 rounded-md border border-sidebar-border bg-sidebar-hover p-3.5">
              <Badge tone={KIND[i.kind].tone} className="self-start">
                {KIND[i.kind].label}
              </Badge>
              <p className="text-[13px] leading-[18px] text-white">{i.text}</p>
              <p className="font-mono text-xs text-sidebar-text">Source · {i.source}</p>
            </li>
          ))}
        </ul>
      )}
      <Link href="/ai-ceo" className={cn(buttonVariants({ variant: "primary" }), "mt-auto w-full")}>
        Open AI CEO chat
      </Link>
    </Card>
  );
}
