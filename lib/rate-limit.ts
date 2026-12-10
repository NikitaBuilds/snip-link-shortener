import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/utils/supabase/admin";

/**
 * Per-IP limits for anonymous callers, stored in Postgres (public.rate_limits via
 * hit_rate_limit) so they hold across server instances and restarts.
 * Raw IPs never leave this file: buckets are "<scope>:<hmac(ip)>".
 */

export const LIMITS = {
  /** suggestName fetches the destination page from our server. */
  suggestName: { limit: 30, windowSeconds: 10 * 60 },
  /** checkAlias runs on (debounced) typing. */
  checkAlias: { limit: 120, windowSeconds: 10 * 60 },
  /** New anonymous sessions (each one is a fresh user with its own link budget). */
  newSession: { limit: 10, windowSeconds: 60 * 60 },
  /** Reports from visitors without a session. */
  report: { limit: 5, windowSeconds: 60 * 60 },
} as const;

export type LimitScope = keyof typeof LIMITS;

/** Client IP as seen by the platform. On Vercel, x-real-ip / x-forwarded-for are set by the edge. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function hashIp(ip: string): string {
  // RATE_LIMIT_SALT if set, else derived from the server secret (never sent to the browser).
  const salt = process.env.RATE_LIMIT_SALT || process.env.SUPABASE_SECRET_KEY || "dev-only-salt";
  return createHmac("sha256", salt).update(ip).digest("base64url").slice(0, 32);
}

/**
 * Records one hit for this caller's IP and returns whether it's still allowed.
 * Fails open: if the database call errors, the visitor isn't blocked.
 */
export async function allowByIp(scope: LimitScope): Promise<boolean> {
  const { limit, windowSeconds } = LIMITS[scope];
  const bucket = `${scope}:${hashIp(await clientIp())}`;
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error(`rate limit (${scope}) failed`, error);
    return true;
  }
  return data !== false;
}
