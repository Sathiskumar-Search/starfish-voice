export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** True when Supabase Auth is configured. Without it the app runs in local dev mode only. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);
