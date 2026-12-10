import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Sessionless clients for the redirect route: no cookies, no auth refresh.
 * `publicClient` acts as the anon role; `adminClient` uses the secret key and bypasses RLS,
 * so only use it for calls granted to service_role (record_click).
 */
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export function createPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    options,
  );
}

export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    options,
  );
}
