"use client";

import { Building2, ChevronsUpDown, Menu, Power, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";

import { LogoMark } from "./logo";

type Props = { aiExecutionEnabled: boolean | null };

export function Sidebar(props: Props) {
  const pathname = usePathname();
  // The drawer remembers the path it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:flex">
        <SidebarContent {...props} pathname={pathname} />
      </aside>

      <button
        type="button"
        aria-label="Open navigation"
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen(true)}
        className="fixed top-3 left-4 z-30 grid size-[38px] place-items-center rounded-md border border-line bg-surface text-ink-2 lg:hidden"
      >
        <Menu className="size-[18px]" strokeWidth={1.75} />
      </button>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-ink/50"
            onClick={() => setOpen(false)}
          />
          <div id="mobile-nav" className="relative flex h-full w-72 max-w-[85vw] shadow-overlay">
            <SidebarContent {...props} pathname={pathname} />
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
              className="absolute top-4 right-3 grid size-8 place-items-center rounded-md text-sidebar-text hover:bg-sidebar-hover hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SidebarContent({ aiExecutionEnabled, pathname }: Props & { pathname: string }) {
  return (
    <div className="flex w-full flex-col gap-[18px] overflow-y-auto bg-sidebar px-4 pt-5 pb-4">
      <Link href="/" className="flex items-center gap-2.5 pl-1.5">
        <LogoMark className="size-7" />
        <div className="leading-tight">
          <div className="text-base font-semibold tracking-tight text-white">StarFish</div>
          <div className="eyebrow text-sidebar-text">AI Company OS</div>
        </div>
      </Link>

      <button
        type="button"
        className="flex items-center gap-2.5 rounded-md border border-sidebar-border bg-sidebar-hover px-3 py-2.5 text-left"
        aria-label="Change company or branch scope"
      >
        <Building2 className="size-4 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-white">StarFish India Pvt. Ltd.</span>
          <span className="block truncate text-xs text-sidebar-text">All branches · company scope</span>
        </span>
        <ChevronsUpDown className="size-3.5 text-sidebar-text" />
      </button>

      <nav aria-label="Main" className="flex flex-col gap-[18px]">
        {NAV.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <div className="eyebrow pb-1.5 pl-2.5">{group.label}</div>
            {group.items.map((item) => {
              const href = `/${item.slug}`;
              const active = item.slug === "" ? pathname === "/" : pathname.startsWith(href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.slug || "home"}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-[34px] items-center gap-2.5 rounded-sm px-2.5 text-[13px] transition-colors",
                    active
                      ? "bg-sidebar-active font-medium text-white"
                      : "text-sidebar-text hover:bg-sidebar-hover hover:text-white",
                  )}
                >
                  <Icon className={cn("size-[18px]", active ? "text-brand" : "")} strokeWidth={1.75} />
                  <span className="flex-1 truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-2.5 rounded-md border border-sidebar-border bg-sidebar-hover p-3">
        <span
          aria-hidden
          className={cn(
            "size-2 rounded-full",
            aiExecutionEnabled === null ? "bg-ink-3" : aiExecutionEnabled ? "bg-success" : "bg-danger",
          )}
        />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[13px] font-medium text-white">
            {aiExecutionEnabled === null
              ? "AI status unknown"
              : aiExecutionEnabled
                ? "AI execution running"
                : "AI execution stopped"}
          </div>
          <div className="text-xs text-sidebar-text">Kill switch · CEO only</div>
        </div>
        <Power className="size-[18px] text-danger" aria-label="Kill switch (Milestone 5)" />
      </div>
    </div>
  );
}
