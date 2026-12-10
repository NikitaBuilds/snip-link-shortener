const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** 62^7 ≈ 3.5 trillion codes. */
export const CODE_LENGTH = 7;

/** Bytes at or above this are dropped so every character is equally likely (62 × 4 = 248). */
const UNBIASED_LIMIT = 248;

/** A random base62 code from the platform CSPRNG (works in Node and the browser). */
export function generateCode(length: number = CODE_LENGTH): string {
  let code = "";
  while (code.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < UNBIASED_LIMIT && code.length < length) {
        code += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return code;
}

/**
 * Codes that would clash with app routes, Next.js internals or public/ files, or look
 * official. Compared lowercase. Mirror of links_code_not_reserved in
 * supabase/migrations/20261210230000_reserve_routes.sql: keep both lists identical.
 * Entries with a dot or underscore can't be custom aliases anyway (ALIAS_PATTERN);
 * they're listed so this stays the single complete reference.
 */
export const RESERVED_CODES: ReadonlySet<string> = new Set([
  // App routes that exist today
  "dashboard", "report",
  // Planned routes
  "api", "auth", "login", "logout", "signin", "signup", "settings", "admin",
  "developers", "status", "pricing", "terms", "privacy", "about", "help",
  // Product words that look official
  "app", "links", "new", "edit", "stats", "health",
  // Next.js internals and metadata file routes
  "_next", "_not-found", "favicon", "favicon.ico", "robots", "robots.txt",
  "sitemap", "sitemap.xml", "manifest", "manifest.json", "manifest.webmanifest",
  "icon", "apple-icon", "opengraph-image", "twitter-image",
  // Static asset names (public/ top level)
  "static", "public", "assets", "sky",
]);

export function isReservedCode(code: string): boolean {
  return RESERVED_CODES.has(code.toLowerCase());
}
