"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-line bg-surface p-8">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="mt-1 text-[13px] text-ink-2">
        The page failed to render. Reference: <code className="font-mono">{error.digest ?? "n/a"}</code>
      </p>
      <Button className="mt-4" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
