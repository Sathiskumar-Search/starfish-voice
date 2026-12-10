"use client";

import { Search } from "lucide-react";
import { useEffect, useRef } from "react";

export function CommandSearch() {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <label className="flex h-[38px] w-full max-w-[460px] items-center gap-2.5 rounded-md border border-line bg-canvas px-3 focus-within:border-line-strong">
      <Search className="size-4 text-ink-3" />
      <input
        ref={ref}
        type="search"
        placeholder="Ask the AI CEO or search records…"
        aria-label="Search or ask the AI CEO"
        className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
      />
      <kbd className="rounded-sm border border-line bg-surface px-1.5 font-mono text-xs text-ink-3">⌘K</kbd>
    </label>
  );
}
