import { CircleAlert } from "lucide-react";

import type { ApiError } from "@/lib/api/types";

const HELP: Record<string, string> = {
  backend_unreachable:
    "Start the API (cd backend && uvicorn app.main:app --reload) or set API_BASE_URL. See README.md.",
  not_authenticated: "Sign in again. In local development you can set AUTH_DEV_BYPASS=true on the API.",
  forbidden: "Your role does not include this view. Ask an administrator for access.",
};

export function ApiErrorPanel({ error }: { error: ApiError }) {
  return (
    <div role="alert" className="flex gap-3 rounded-lg border border-danger/20 bg-danger-soft p-5">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-danger" />
      <div>
        <h2 className="text-sm font-semibold text-danger">Could not load live data</h2>
        <p className="mt-1 text-[13px] text-ink-2">{error.message}</p>
        <p className="mt-1 text-[13px] text-ink-2">{HELP[error.code] ?? `Error code: ${error.code}`}</p>
      </div>
    </div>
  );
}
