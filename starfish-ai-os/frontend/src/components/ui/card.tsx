import * as React from "react";

import { cn } from "@/lib/utils";

export function Card({
  className,
  tone = "light",
  ...props
}: React.ComponentProps<"section"> & { tone?: "light" | "dark" }) {
  return (
    <section
      className={cn(
        "flex flex-col gap-4 rounded-lg border px-5 pt-[18px] pb-5 shadow-card",
        tone === "dark"
          ? "border-sidebar-border bg-sidebar text-white"
          : "border-line bg-surface",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  icon,
  tone = "light",
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "light" | "dark";
}) {
  return (
    <header className="flex items-center gap-3">
      {icon}
      <div className="min-w-0 flex-1">
        <h2 className={cn("text-base font-semibold tracking-tight", tone === "dark" ? "text-white" : "text-ink")}>
          {title}
        </h2>
        {description ? (
          <p className={cn("text-[13px]", tone === "dark" ? "text-sidebar-text" : "text-ink-3")}>
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </header>
  );
}
