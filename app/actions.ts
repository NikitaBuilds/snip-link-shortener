"use server";

import { headers } from "next/headers";
import { z } from "zod";
import type { Link } from "@/components/dashboard/queries";
import {
  aliasProblem,
  alternativeCandidates,
  extractTitle,
  numberedCandidates,
  randomAlias,
  slugifyAlias,
  slugifyTitle,
} from "@/lib/alias";
import { EXPIRY_OPTIONS, createLinkSchema, customAlias, destinationUrl, type CreateLinkInput } from "@/lib/schemas";
import { allowByIp } from "@/lib/rate-limit";
import { safeFetchHtml } from "@/lib/safe-fetch";
import { generateCode, isReservedCode } from "@/lib/short-code";
import { createClient } from "@/utils/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const UNIQUE_VIOLATION = "23505";
const MAX_ATTEMPTS = 3;
/** Links one visitor (session) may create per hour. */
const LINKS_PER_HOUR = 20;

const LINK_COLUMNS =
  "id, code, url, is_active, expires_at, click_count, last_clicked_at, created_at";

function toLink(row: Record<string, unknown>): Link {
  return {
    id: row.id as string,
    code: row.code as string,
    url: row.url as string,
    is_active: row.is_active as boolean,
    expires_at: (row.expires_at as string | null) ?? null,
    click_count: Number(row.click_count ?? 0),
    last_clicked_at: (row.last_clicked_at as string | null) ?? null,
    created_at: row.created_at as string,
  };
}

// ============================================================================
// createLink
// ============================================================================

export type CreateLinkError =
  | "invalid_url"
  | "invalid_alias"
  | "self_link"
  | "rate_limited"
  | "alias_taken"
  | "session"
  | "no_free_code"
  | "unknown";

export type CreateLinkResult =
  | { ok: true; link: Link }
  | {
      ok: false;
      error: CreateLinkError;
      message: string;
      field?: "url" | "alias";
      /** Up to three free alternatives when the chosen alias is taken. */
      suggestions?: string[];
    };

/** Create a short link. Signs the visitor in anonymously on their first link. */
export async function createLink(input: CreateLinkInput): Promise<CreateLinkResult> {
  const fail = (
    error: CreateLinkError,
    message: string,
    extra?: { field?: "url" | "alias"; suggestions?: string[] },
  ): CreateLinkResult => ({ ok: false, error, message, ...extra });

  const parsed = createLinkSchema.safeParse(input ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const isAlias = issue?.path[0] === "alias";
    return fail(
      isAlias ? "invalid_alias" : "invalid_url",
      issue?.message ?? "That link doesn't look right.",
      { field: isAlias ? "alias" : "url" },
    );
  }
  const { url, alias, expiresIn } = parsed.data;

  // A short link to this site would redirect to itself.
  const host = (await headers()).get("host");
  if (host && new URL(url).host === host) {
    return fail("self_link", "That link already points here.", { field: "url" });
  }

  const supabase = await createClient();

  // No login: the first link a visitor makes signs them in anonymously.
  const { data: claims } = await supabase.auth.getClaims();
  let userId = claims?.claims.sub;
  if (userId) {
    if (await overHourlyLimit(supabase)) {
      return fail(
        "rate_limited",
        `You've made ${LINKS_PER_HOUR} links in the last hour. Try again a bit later.`,
      );
    }
  } else {
    // Each new session is a new user with a fresh link budget, so cap them per IP.
    if (!(await allowByIp("newSession"))) {
      return fail("rate_limited", "Too many new sessions from your network. Try again a bit later.");
    }
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user) {
      console.error("signInAnonymously failed", error);
      return fail("session", "Couldn't start a session. Try again.");
    }
    userId = data.user.id;
  }

  const hours = EXPIRY_OPTIONS[expiresIn].hours;
  const expiresAt = hours ? new Date(Date.now() + hours * 3_600_000).toISOString() : null;
  const insert = (code: string) =>
    supabase
      .from("links")
      .insert({ code, url, user_id: userId, expires_at: expiresAt })
      .select(LINK_COLUMNS)
      .single();

  if (alias) {
    const { data, error } = await insert(alias);
    if (!error && data) return { ok: true, link: toLink(data) };
    if (error?.code === UNIQUE_VIOLATION) {
      return fail("alias_taken", `“${alias}” is taken.`, {
        field: "alias",
        suggestions: await freeAlternatives(supabase, alias),
      });
    }
    return insertFailed(error);
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const code = generateCode();
    if (isReservedCode(code)) continue;
    const { data, error } = await insert(code);
    if (!error && data) return { ok: true, link: toLink(data) };
    if (error?.code !== UNIQUE_VIOLATION) return insertFailed(error);
  }
  return fail("no_free_code", "Couldn't find a free short code. Try again.");

  /** The links_enforce_rules trigger backs up the checks above; map its errors. */
  function insertFailed(error: { code?: string; message?: string } | null): CreateLinkResult {
    if (error?.message === "rate_limited") {
      return fail("rate_limited", `You've made ${LINKS_PER_HOUR} links in the last hour. Try again a bit later.`);
    }
    if (error?.message === "invalid_url") {
      return fail("invalid_url", "Enter a full web address, like https://example.com/page.", { field: "url" });
    }
    console.error("insert link failed", error);
    return fail("unknown", "Couldn't save the link. Try again.");
  }
}

/** Counts the caller's own links from the last hour (RLS scopes the count to them). */
async function overHourlyLimit(supabase: Supabase): Promise<boolean> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error } = await supabase
    .from("links")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since);
  if (error) {
    console.error("rate limit count failed", error);
    return false; // Fail open: a counting error shouldn't block a real visitor.
  }
  return (count ?? 0) >= LINKS_PER_HOUR;
}

// ============================================================================
// Alias availability helpers
// ============================================================================

/** Which candidates are still free, in order (one available_codes call, max 20). */
async function availableCodes(supabase: Supabase, candidates: string[]): Promise<string[] | null> {
  if (candidates.length === 0) return [];
  const { data, error } = await supabase.rpc("available_codes", {
    p_codes: candidates.slice(0, 20),
  });
  if (error) {
    console.error("available_codes failed", error);
    return null;
  }
  return (data as string[] | null) ?? [];
}

/** Up to three free alternatives for a taken/reserved alias: launch-2, launch-links, launch-2026… */
async function freeAlternatives(supabase: Supabase, alias: string): Promise<string[]> {
  const base = slugifyAlias(alias) ?? alias.toLowerCase();
  const free = await availableCodes(supabase, alternativeCandidates(base, new Date().getFullYear()));
  return (free ?? []).slice(0, 3);
}

// ============================================================================
// checkAlias
// ============================================================================

export type CheckAliasResult =
  | { available: true }
  | { available: false; reason: "invalid" | "reserved" | "taken"; suggestions: string[] };

/** Is this custom alias usable right now? Suggestions are verified free. */
export async function checkAlias(alias: string): Promise<CheckAliasResult> {
  const value = String(alias ?? "").trim().toLowerCase().slice(0, 64);
  // Over the per-IP limit: don't hit the database; creation stays the judge of "taken".
  if (!(await allowByIp("checkAlias"))) return { available: true };
  const problem = aliasProblem(value);
  const supabase = await createClient();

  if (problem) {
    // For an invalid alias, suggest from its closest valid slug (e.g. "My Launch!" → my-launch).
    const slug = problem === "invalid" ? slugifyAlias(value) : value;
    if (!slug) return { available: false, reason: problem, suggestions: [] };
    const candidates = problem === "invalid" && !isReservedCode(slug)
      ? [slug, ...alternativeCandidates(slug, new Date().getFullYear())]
      : alternativeCandidates(slug, new Date().getFullYear());
    const free = await availableCodes(supabase, candidates);
    return { available: false, reason: problem, suggestions: (free ?? []).slice(0, 3) };
  }

  const free = await availableCodes(supabase, [value]);
  if (free === null) {
    // Can't tell: let creation be the judge rather than blocking the visitor.
    return { available: true };
  }
  if (free.includes(value)) return { available: true };
  return { available: false, reason: "taken", suggestions: await freeAlternatives(supabase, value) };
}

// ============================================================================
// suggestName
// ============================================================================

export type SuggestNameResult = { code: string; source: "title" | "random" };

/**
 * A free alias for a destination: its page title slugified (pricing, pricing-2 …),
 * else a random 7-char alias. The page is fetched through the SSRF guard (lib/safe-fetch).
 */
export async function suggestName(url: string): Promise<SuggestNameResult> {
  const supabase = await createClient();
  const randoms = [randomAlias(), randomAlias(), randomAlias()];

  let titleCandidates: string[] = [];
  const parsed = destinationUrl.safeParse(String(url ?? ""));
  // The page fetch is the expensive, outward-facing part: it's what the per-IP limit guards.
  // Over the limit, skip it and fall through to a random name.
  if (parsed.success && (await allowByIp("suggestName"))) {
    try {
      const page = await safeFetchHtml(parsed.data);
      const title = extractTitle(page.html);
      const slug = title ? slugifyTitle(title) : null;
      if (slug) titleCandidates = numberedCandidates(slug, 20 - randoms.length);
    } catch {
      // Unreachable, blocked, slow, or not HTML: fall back to a random name.
    }
  }

  const free = await availableCodes(supabase, [...titleCandidates, ...randoms]);
  const pick = free?.[0];
  if (pick && titleCandidates.includes(pick)) return { code: pick, source: "title" };
  return { code: pick ?? randoms[0], source: "random" };
}

// ============================================================================
// renameLink
// ============================================================================

export type RenameLinkError = "taken" | "has_clicks" | "invalid" | "not_found" | "unknown";

export type RenameLinkResult =
  | { ok: true; link: Link }
  | { ok: false; error: RenameLinkError; suggestions?: string[] };

const renameSchema = z.object({ id: z.uuid(), code: customAlias });

/** Change a link's code. Only allowed before it has any clicks (enforced by rename_link). */
export async function renameLink(id: string, code: string): Promise<RenameLinkResult> {
  const parsed = renameSchema.safeParse({ id, code });
  if (!parsed.success) {
    const onId = parsed.error.issues[0]?.path[0] === "id";
    return { ok: false, error: onId ? "not_found" : "invalid" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rename_link", {
    p_id: parsed.data.id,
    p_code: parsed.data.code,
  });

  if (!error && data) {
    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
    if (row) return { ok: true, link: toLink(row) };
    return { ok: false, error: "not_found" };
  }

  switch (error?.code) {
    case "P0002":
      return { ok: false, error: "not_found" };
    case "P0001":
      return { ok: false, error: "has_clicks" };
    case "22023":
    case "23514": // check constraint (format / reserved) as a backstop
      return { ok: false, error: "invalid" };
    case UNIQUE_VIOLATION:
      return {
        ok: false,
        error: "taken",
        suggestions: await freeAlternatives(supabase, parsed.data.code),
      };
    default:
      console.error("rename_link failed", error);
      return { ok: false, error: "unknown" };
  }
}
