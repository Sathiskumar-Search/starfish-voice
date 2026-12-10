import { Bell } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { Me } from "@/lib/api/types";

import { CommandSearch } from "./command-search";

function initials(me: Me | null) {
  if (!me) return "?";
  if (me.roles.includes("ceo")) return "CEO";
  return (me.email ?? "?").slice(0, 2).toUpperCase();
}

const ROLE_LABEL: Record<string, string> = {
  ceo: "Human CEO",
  board: "Board member",
  admin: "Administrator",
  branch_manager: "Branch manager",
  department_manager: "Department manager",
  employee: "Employee",
  auditor: "Auditor",
};

export function Topbar({ me, demo }: { me: Me | null; demo: boolean }) {
  const title = me ? (ROLE_LABEL[me.roles[0] ?? ""] ?? me.email ?? "Signed in") : "Not signed in";
  const scope = me ? (me.company_wide ? "Full company access" : `${me.branch_ids.length} branch scope`) : "";

  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface/95 px-6 py-3 backdrop-blur max-lg:pl-16 lg:px-8">
      <CommandSearch />
      <div className="flex-1" />
      {demo ? <Badge tone="brand" className="hidden md:inline-flex">Demo data · not real company figures</Badge> : null}
      {me?.dev_bypass ? <Badge tone="warning" className="hidden md:inline-flex">Dev sign-in bypass</Badge> : null}
      <button
        type="button"
        aria-label="Notifications"
        className="grid size-[38px] place-items-center rounded-md border border-line text-ink-2 hover:bg-hover"
      >
        <Bell className="size-[18px]" strokeWidth={1.75} />
      </button>
      <div className="flex items-center gap-2.5">
        <div className="grid size-[34px] place-items-center rounded-full bg-ink text-xs font-medium text-brand">
          {initials(me)}
        </div>
        <div className="hidden leading-tight sm:block">
          <div className="text-[13px] font-medium">{title}</div>
          <div className="text-xs text-ink-3">{scope}</div>
        </div>
        {me && !me.dev_bypass ? (
          <form action="/auth/signout" method="post">
            <button type="submit" className="ml-1 text-xs text-ink-3 underline-offset-2 hover:text-ink hover:underline">
              Sign out
            </button>
          </form>
        ) : null}
      </div>
    </header>
  );
}
