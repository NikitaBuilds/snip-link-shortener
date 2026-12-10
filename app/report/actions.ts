"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import { DETAILS_MAX_LENGTH, REPORT_REASONS, type ReportReason } from "./reasons";

type Field = "code" | "reason" | "details";
type FormEcho = { code: string; reason: string; details: string };

export type ReportState =
  | { status: "idle" }
  | ({ status: "error"; message: string; field?: Field } & FormEcho)
  | { status: "success" };

/** Reports one reporter (signed-in user, else IP) may send per hour. */
const REPORTS_PER_HOUR = 5;
const HOUR_MS = 3_600_000;

/** Hosts a pasted short link may use, besides the one this request came in on. */
const KNOWN_HOSTS = ["snip.to"];
const CODE_FORMAT = /^[A-Za-z0-9_-]{3,32}$/;

const reportSchema = z
  .object({
    code: z.string().trim().min(1, "Paste the short link you want to report."),
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], {
      error: "Pick a reason.",
    }),
    details: z
      .string()
      .trim()
      .max(DETAILS_MAX_LENGTH, `Keep details to ${DETAILS_MAX_LENGTH} characters or fewer.`)
      .transform((value) => value || null),
  })
  .refine((data) => data.reason !== "other" || data.details, {
    path: ["details"],
    message: "Tell us a little about what's wrong.",
  });

export async function reportLink(
  _previous: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const echo: FormEcho = {
    code: String(formData.get("code") ?? ""),
    reason: String(formData.get("reason") ?? ""),
    details: String(formData.get("details") ?? ""),
  };
  const fail = (message: string, field?: Field): ReportState => ({
    status: "error",
    message,
    field,
    ...echo,
  });

  const parsed = reportSchema.safeParse(echo);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue?.message ?? "Check the form and try again.", issue?.path[0] as Field);
  }
  const { reason, details } = parsed.data;

  const requestHeaders = await headers();
  const code = normaliseCode(parsed.data.code, requestHeaders.get("host"));
  if (!code) {
    return fail("That doesn't look like one of our short links.", "code");
  }

  const admin = createAdminClient();

  // available_codes returns the codes that are free, so getting ours back means it doesn't exist.
  const { data: free, error: lookupError } = await admin.rpc("available_codes", {
    p_codes: [code],
  });
  if (lookupError) {
    console.error("available_codes failed", lookupError);
    return fail("Couldn't send the report. Try again.");
  }
  if ((free as string[] | null)?.includes(code)) {
    return fail("We couldn't find that link.", "code");
  }

  // Reporter comes from the session only, never from the form. No session: report anonymously.
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const reporterId = claims?.claims.sub ?? null;

  const limited = reporterId
    ? await userOverLimit(admin, reporterId)
    : ipOverLimit(clientIp(requestHeaders));
  if (limited) {
    return fail("You've sent a lot of reports in the last hour. Try again a bit later.");
  }

  const { error } = await admin
    .from("reports")
    .insert({ code, reason, details, reporter_id: reporterId });
  if (error) {
    console.error("insert report failed", error);
    return fail("Couldn't send the report. Try again.");
  }

  return { status: "success" };
}

/**
 * "abc", "/abc", "snip.to/abc", "https://snip.to/abc?x=1" or a link on this site → "abc".
 * Links on any other host are rejected. Codes are case-sensitive, so the path is left as is.
 */
function normaliseCode(input: string, host: string | null): string | null {
  let value = input.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const slash = value.indexOf("/");
  if (slash > 0) {
    const inputHost = value.slice(0, slash).toLowerCase().replace(/^www\./, "");
    const allowed = [...KNOWN_HOSTS, host?.toLowerCase()].filter(Boolean);
    if (!allowed.includes(inputHost)) return null;
    value = value.slice(slash);
  } else if (value.includes(".") || value.includes(":")) {
    return null; // A bare host ("snip.to", "localhost:3000") with no code.
  }
  const code = value.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
  return CODE_FORMAT.test(code) ? code : null;
}

type Admin = ReturnType<typeof createAdminClient>;

/** Signed-in (incl. anonymous) reporters: counted from the reports table. */
async function userOverLimit(admin: Admin, reporterId: string): Promise<boolean> {
  const since = new Date(Date.now() - HOUR_MS).toISOString();
  const { count, error } = await admin
    .from("reports")
    .select("id", { count: "exact", head: true })
    .eq("reporter_id", reporterId)
    .gte("created_at", since);
  if (error) {
    console.error("report rate limit count failed", error);
    return false; // Fail open: a counting error shouldn't block a real report.
  }
  return (count ?? 0) >= REPORTS_PER_HOUR;
}

/**
 * Reporters without a session: an in-memory window per IP. The IP is never stored in the DB.
 * Per server instance and reset on restart, so it is a speed bump, not a guarantee.
 */
const recentByIp = new Map<string, number[]>();

function ipOverLimit(ip: string): boolean {
  const now = Date.now();
  if (recentByIp.size > 10_000) {
    for (const [key, times] of recentByIp) {
      if (times.every((t) => now - t >= HOUR_MS)) recentByIp.delete(key);
    }
  }
  const times = (recentByIp.get(ip) ?? []).filter((t) => now - t < HOUR_MS);
  if (times.length >= REPORTS_PER_HOUR) {
    recentByIp.set(ip, times);
    return true;
  }
  times.push(now);
  recentByIp.set(ip, times);
  return false;
}

function clientIp(requestHeaders: Headers): string {
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || requestHeaders.get("x-real-ip") || "unknown";
}
