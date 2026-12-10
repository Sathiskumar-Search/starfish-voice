import { Suspense } from "react";

import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { apiGet } from "@/lib/api/server";
import type { Me } from "@/lib/api/types";

async function LiveSidebar() {
  const res = await apiGet<{ ai_execution_enabled: boolean }>("/system/ai-status");
  return <Sidebar aiExecutionEnabled={res.ok ? res.data.ai_execution_enabled : null} />;
}

async function LiveTopbar() {
  const res = await apiGet<Me>("/auth/me");
  // Milestone 1 serves only demo data; Milestone 2 reads data_source from the API.
  return <Topbar me={res.ok ? res.data : null} demo />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <Suspense fallback={<Sidebar aiExecutionEnabled={null} />}>
        <LiveSidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<Topbar me={null} demo />}>
          <LiveTopbar />
        </Suspense>
        <main className="flex flex-1 flex-col gap-6 px-6 pt-7 pb-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
