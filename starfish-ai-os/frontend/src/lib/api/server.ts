import "server-only";

import { connection } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

import type { ApiResult } from "./types";

const API_BASE_URL = (process.env.API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, "");

/**
 * Server-side call to the FastAPI backend with the signed-in user's access token.
 * The backend re-checks every permission; nothing here is an authorization decision.
 */
export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  // Per-user data: always render at request time, never during prerendering.
  await connection();
  const headers: Record<string, string> = { Accept: "application/json" };
  // Lets the web server reach an API deployment that sits behind Vercel Deployment Protection.
  const bypass = process.env.API_PROTECTION_BYPASS;
  if (bypass) headers["x-vercel-protection-bypass"] = bypass;
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        error: {
          status: res.status,
          code: body?.error?.code ?? "http_error",
          message: body?.error?.message ?? res.statusText,
        },
      };
    }
    return { ok: true, data: body as T };
  } catch (err) {
    // Log the internal address on the server only; the page gets a generic message.
    console.error(`API request failed: ${API_BASE_URL}/api/v1${path}`, err);
    return { ok: false, error: { status: 0, code: "backend_unreachable", message: "The StarFish API is not reachable right now." } };
  }
}
