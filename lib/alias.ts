/** Pure helpers for custom aliases: page titles → slugs, and free-alternative candidates. */
import { ALIAS_MAX_LENGTH, customAlias } from "@/lib/schemas";
import { generateCode, isReservedCode } from "@/lib/short-code";

export const ALIAS_PATTERN = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

/** Why an alias can't be used as-is, or null when it is well-formed and not reserved. */
export function aliasProblem(alias: string): "invalid" | "reserved" | null {
  const value = alias.trim().toLowerCase();
  if (!ALIAS_PATTERN.test(value)) return "invalid";
  if (isReservedCode(value)) return "reserved";
  return null;
}

export function isValidAlias(alias: string): boolean {
  return customAlias.safeParse(alias).success;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  middot: "·", raquo: "»", laquo: "«", hellip: "…", rsquo: "’", lsquo: "‘",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? whole;
  });
}

/** The page's <title> (falling back to og:title), decoded and whitespace-collapsed. */
export function extractTitle(html: string): string | null {
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const og =
    /<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ??
    /<meta\b[^>]*content=["']([^"']*)["'][^>]*property=["']og:title["']/i.exec(html)?.[1];
  const raw = (title && title.trim()) || og;
  if (!raw) return null;
  const text = decodeEntities(raw).replace(/\s+/g, " ").trim();
  return text || null;
}

/** Leaves room for a "-NN" suffix inside the 32-char limit. */
const SLUG_MAX = ALIAS_MAX_LENGTH - 4;

function toSlug(text: string, max: number): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= max) return slug;
  // Cut at a word boundary when one is reasonably close, else hard-cut.
  const cut = slug.slice(0, max + 1);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen >= 3 ? cut.slice(0, lastHyphen) : slug.slice(0, max)).replace(/-+$/, "");
}

/**
 * "Pricing | Vercel" → "pricing"; "How to Cook Rice — Serious Eats" → "how-to-cook-rice".
 * Uses the part before a site-name separator when that part is meaningful on its own.
 * Returns null when no valid alias can be made.
 */
export function slugifyTitle(title: string): string | null {
  const segments = title.split(/\s+[|–—·•:»-]\s+/);
  for (const text of [segments[0], title]) {
    const slug = toSlug(text, SLUG_MAX);
    if (slug.length >= 3 && isValidAlias(slug)) return slug;
  }
  return null;
}

/** A free-form string → the closest valid alias base, or null. */
export function slugifyAlias(input: string): string | null {
  const slug = toSlug(input, SLUG_MAX);
  return slug.length >= 3 && !isReservedCode(slug) && ALIAS_PATTERN.test(slug) ? slug : null;
}

/** A random lowercase alias (7 chars of [a-z0-9]) that is not reserved. */
export function randomAlias(): string {
  for (;;) {
    const code = generateCode().toLowerCase();
    if (!isReservedCode(code)) return code;
  }
}

/** Trim a base so `${base}${suffix}` fits the alias limit. */
function withSuffix(base: string, suffix: string): string {
  return `${base.slice(0, ALIAS_MAX_LENGTH - suffix.length).replace(/-+$/, "")}${suffix}`;
}

/** slug, slug-2, slug-3 … (max 20 total: the available_codes limit). */
export function numberedCandidates(slug: string, count = 12): string[] {
  const list = [slug];
  for (let n = 2; list.length < count; n++) list.push(withSuffix(slug, `-${n}`));
  return unique(list.filter(isValidAlias));
}

/**
 * Alternatives for a taken or reserved alias, best first:
 * launch-2, launch-links, launch-2026, my-launch, launch-3, launch-x7k …
 */
export function alternativeCandidates(base: string, year: number): string[] {
  const list = [
    withSuffix(base, "-2"),
    withSuffix(base, "-links"),
    withSuffix(base, `-${year}`),
    `my-${base}`.slice(0, ALIAS_MAX_LENGTH).replace(/-+$/, ""),
    withSuffix(base, "-3"),
    withSuffix(base, "-link"),
    withSuffix(base, "-4"),
    withSuffix(base, "-hq"),
    ...Array.from({ length: 4 }, () => withSuffix(base, `-${generateCode(3).toLowerCase()}`)),
  ];
  return unique(list.filter((alias) => alias !== base && isValidAlias(alias))).slice(0, 20);
}

function unique(list: string[]): string[] {
  return [...new Set(list)];
}
