"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { type LoginInput, loginSchema, safeNextPath } from "@/lib/validation/auth";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Sign in is not configured on this deployment.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      // Same message for unknown user and wrong password.
      setServerError("Email or password is incorrect.");
      return;
    }
    router.replace(safeNextPath(params.get("next")));
    router.refresh();
  }

  const field =
    "h-10 w-full rounded-md border border-line bg-surface px-3 text-sm outline-none focus:border-ink-3 aria-invalid:border-danger";

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium">Work email</span>
        <input type="email" autoComplete="email" className={field} aria-invalid={!!errors.email} {...register("email")} />
        {errors.email ? <span className="text-xs text-danger">{errors.email.message}</span> : null}
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium">Password</span>
        <input type="password" autoComplete="current-password" className={field} aria-invalid={!!errors.password} {...register("password")} />
        {errors.password ? <span className="text-xs text-danger">{errors.password.message}</span> : null}
      </label>
      {serverError ? (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" variant="dark" className="h-10" disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
