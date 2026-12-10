"use client";

import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from "recharts";

import { formatInr } from "@/lib/utils";

export function AiCostChart({ daily }: { daily: { day: string; cost_inr: number }[] }) {
  const data = daily.map((d) => ({
    ...d,
    label: new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
  }));
  return (
    <div className="h-[88px] w-full" aria-label="Daily AI spend, last 10 days">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap={6}>
          <XAxis dataKey="label" hide />
          <Tooltip
            cursor={{ fill: "var(--color-hover)" }}
            formatter={(v) => [formatInr(Number(v)), "AI spend"]}
            contentStyle={{ borderRadius: 10, border: "1px solid var(--color-line)", fontSize: 12, boxShadow: "var(--shadow-card)" }}
          />
          <Bar dataKey="cost_inr" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((d, i) => (
              <Cell key={d.day} fill={i === data.length - 1 ? "var(--color-brand)" : "var(--color-line-strong)"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
