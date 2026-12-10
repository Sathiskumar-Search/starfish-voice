import type { Metadata } from "next";
import { Suspense } from "react";

import { LogoMark } from "@/components/shell/logo";
import { isSupabaseConfigured } from "@/lib/supabase/config";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_520px]">
      <section className="hidden flex-col justify-between bg-sidebar p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <LogoMark className="size-8" />
          <span className="text-lg font-semibold tracking-tight">StarFish AI OS</span>
        </div>
        <div className="max-w-md">
          <p className="eyebrow text-sidebar-text">StarFish India Pvt. Ltd.</p>
          <h1 className="mt-3 text-[32px] leading-10 font-semibold tracking-tight">
            One operating layer for every branch, department and AI agent.
          </h1>
          <p className="mt-3 text-sm text-sidebar-text">
            AI agents analyse, plan and draft. People approve anything that commits money, stock,
            customers or safety.
          </p>
        </div>
        <p className="text-xs text-sidebar-text">Access is logged. Use your company account only.</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 mb-6 text-[13px] text-ink-2">Use the account your administrator created for you.</p>
          {isSupabaseConfigured ? (
            <Suspense>
              <LoginForm />
            </Suspense>
          ) : (
            <div role="status" className="rounded-md border border-warning/30 bg-warning-soft p-4 text-[13px] text-warning">
              Sign in is not configured. Set NEXT_PUBLIC_SUPABASE_URL and
              NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see docs/ENVIRONMENT_VARIABLES.md). In local
              development the app opens without sign in.
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
