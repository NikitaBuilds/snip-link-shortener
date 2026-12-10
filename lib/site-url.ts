import "server-only";

/**
 * The app's own origin, from the server-only SITE_URL env (e.g. http://localhost:3000).
 * Use this instead of the request's Host header for server-to-self fetches: Host
 * is client-controlled. Unset in development falls back to this dev server;
 * unset or invalid in production returns null, so callers skip the fetch.
 */
export function siteUrl(): URL | null {
  const raw = process.env.SITE_URL?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      if (url.protocol === "http:" || url.protocol === "https:") return url;
    } catch {
      // Falls through to the warning below.
    }
    console.error("SITE_URL must be an absolute http(s) URL");
    return null;
  }
  if (process.env.NODE_ENV === "development") {
    return new URL(`http://127.0.0.1:${process.env.PORT ?? 3000}`);
  }
  return null;
}
