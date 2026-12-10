/**
 * SSRF-safe HTML fetch for server code (Node runtime only).
 *
 * - http/https only, default ports (80/443) only, no credentials in the URL.
 * - Every address a hostname resolves to is checked inside the socket's own DNS lookup,
 *   so the address we validate is the address we connect to (no DNS-rebinding gap).
 *   IP-literal hosts skip DNS, so they are checked before the request.
 * - Redirects are followed manually (max 3), each hop re-validated.
 * - One AbortSignal bounds the whole thing (default 2s); the body is capped at 64KB
 *   (after decompression) and only text/html is read.
 */
import * as dns from "node:dns";
import * as http from "node:http";
import * as https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import * as zlib from "node:zlib";

export const SAFE_FETCH_TIMEOUT_MS = 2_000;
export const SAFE_FETCH_MAX_BYTES = 64 * 1024;
export const SAFE_FETCH_MAX_REDIRECTS = 3;

export type SafeFetchErrorCode =
  | "bad_url"
  | "blocked_address"
  | "too_many_redirects"
  | "bad_status"
  | "not_html"
  | "timeout"
  | "network";

export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;
  constructor(code: SafeFetchErrorCode, message: string = code) {
    super(message);
    this.name = "SafeFetchError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// IP classification
// ---------------------------------------------------------------------------

function parseIPv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const bytes = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  return bytes.every((b) => b >= 0 && b <= 255) ? bytes : null;
}

/** 16 bytes, or null. Accepts "::", embedded IPv4 ("::ffff:1.2.3.4") and zone ids ("fe80::1%en0"). */
function parseIPv6(input: string): number[] | null {
  const ip = input.replace(/^\[|\]$/g, "").split("%")[0];
  const halves = ip.split("::");
  if (halves.length > 2) return null;

  const toGroups = (part: string): number[] | null => {
    if (part === "") return [];
    const groups: number[] = [];
    const pieces = part.split(":");
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      if (i === pieces.length - 1 && piece.includes(".")) {
        const v4 = parseIPv4(piece);
        if (!v4) return null;
        groups.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else if (/^[0-9a-f]{1,4}$/i.test(piece)) {
        groups.push(parseInt(piece, 16));
      } else {
        return null;
      }
    }
    return groups;
  };

  const head = toGroups(halves[0]);
  const tail = halves.length === 2 ? toGroups(halves[1]) : [];
  if (!head || !tail) return null;

  let groups: number[];
  if (halves.length === 2) {
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return null;
    groups = [...head, ...Array<number>(missing).fill(0), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  return groups.flatMap((g) => [g >> 8, g & 0xff]);
}

function isPublicIPv4([a, b, c]: number[]): boolean {
  if (a === 0) return false; // 0.0.0.0/8 "this network" (incl. unspecified)
  if (a === 10) return false; // private
  if (a === 100 && (b & 0xc0) === 64) return false; // 100.64.0.0/10 CGNAT
  if (a === 127) return false; // loopback
  if (a === 169 && b === 254) return false; // link-local (incl. cloud metadata)
  if (a === 172 && (b & 0xf0) === 16) return false; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF protocol / TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return false; // 6to4 relay anycast
  if (a === 192 && b === 168) return false; // private
  if (a === 198 && (b & 0xfe) === 18) return false; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
  if (a >= 224) return false; // multicast 224/4, reserved 240/4, broadcast
  return true;
}

function isPublicIPv6(bytes: number[]): boolean {
  const zeros = (from: number, to: number) => bytes.slice(from, to).every((b) => b === 0);
  const v4At = (offset: number) => bytes.slice(offset, offset + 4);

  // ::ffff:a.b.c.d (IPv4-mapped): judge the IPv4 address.
  if (zeros(0, 10) && bytes[10] === 0xff && bytes[11] === 0xff) return isPublicIPv4(v4At(12));
  // :: (unspecified), ::1 (loopback), ::a.b.c.d (deprecated IPv4-compatible).
  if (zeros(0, 12)) return false;
  // 64:ff9b::/96 NAT64: judge the embedded IPv4 address.
  if (bytes[0] === 0x00 && bytes[1] === 0x64 && bytes[2] === 0xff && bytes[3] === 0x9b && zeros(4, 12)) {
    return isPublicIPv4(v4At(12));
  }
  // 2002::/16 6to4: judge the embedded IPv4 address.
  if (bytes[0] === 0x20 && bytes[1] === 0x02) return isPublicIPv4(v4At(2));

  // Only global unicast (2000::/3) is public. This rejects fc00::/7 (ULA), fe80::/10
  // (link-local), fec0::/10 (site-local), ff00::/8 (multicast), 64:ff9b:1::/48, 100::/64 …
  if ((bytes[0] & 0xe0) !== 0x20) return false;
  // 2001:0000::/23 IETF protocol assignments (incl. 2001::/32 Teredo).
  if (bytes[0] === 0x20 && bytes[1] === 0x01 && bytes[2] < 0x02) return false;
  // 2001:db8::/32 and 3fff::/20 documentation.
  if (bytes[0] === 0x20 && bytes[1] === 0x01 && bytes[2] === 0x0d && bytes[3] === 0xb8) return false;
  if (bytes[0] === 0x3f && bytes[1] === 0xff && (bytes[2] & 0xf0) === 0) return false;
  return true;
}

/**
 * True only for a publicly routable unicast IP address. Anything private, loopback,
 * link-local, CGNAT, multicast, unspecified, reserved, documentation, or unparseable is false.
 */
export function isPublicAddress(ip: string): boolean {
  const v4 = parseIPv4(ip);
  if (v4) return isPublicIPv4(v4);
  const v6 = parseIPv6(ip);
  if (v6) return isPublicIPv6(v6);
  return false;
}

// ---------------------------------------------------------------------------
// URL + DNS checks
// ---------------------------------------------------------------------------

/** Throws SafeFetchError("bad_url" | "blocked_address") if the URL may not be fetched. */
export function assertFetchableUrl(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SafeFetchError("bad_url", "Only http and https are allowed.");
  }
  if (url.username || url.password) {
    throw new SafeFetchError("bad_url", "Credentials in URLs are not allowed.");
  }
  if (url.port !== "" && url.port !== "80" && url.port !== "443") {
    throw new SafeFetchError("bad_url", "Only ports 80 and 443 are allowed.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host) throw new SafeFetchError("bad_url", "Missing host.");
  if (isIP(host) !== 0 && !isPublicAddress(host)) {
    throw new SafeFetchError("blocked_address", `Blocked address ${host}.`);
  }
  if (host === "localhost" || host.endsWith(".localhost")) {
    throw new SafeFetchError("blocked_address", "Blocked host localhost.");
  }
}

/**
 * DNS lookup used by the socket itself: resolves every address and refuses the
 * connection if any of them is not public (stricter than checking only the first).
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "");
    if (addresses.length === 0) {
      return callback(new SafeFetchError("network", `No addresses for ${hostname}.`), "");
    }
    const blocked = addresses.find((entry) => !isPublicAddress(entry.address));
    if (blocked) {
      return callback(
        new SafeFetchError("blocked_address", `${hostname} resolves to ${blocked.address}.`),
        "",
      );
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

// ---------------------------------------------------------------------------
// Fetch
// ---------------------------------------------------------------------------

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

type Hop =
  | { kind: "redirect"; location: string }
  | { kind: "page"; html: string };

function toSafeFetchError(error: unknown, signal: AbortSignal): SafeFetchError {
  if (error instanceof SafeFetchError) return error;
  if (signal.aborted) return new SafeFetchError("timeout", "Timed out.");
  // Errors raised inside safeLookup can arrive wrapped by the socket layer.
  const cause = (error as { cause?: unknown } | null)?.cause;
  if (cause instanceof SafeFetchError) return cause;
  return new SafeFetchError("network", error instanceof Error ? error.message : "Network error.");
}

function charsetOf(contentType: string): string {
  const match = /charset\s*=\s*"?([\w.:-]+)/i.exec(contentType);
  const label = match?.[1] ?? "utf-8";
  try {
    new TextDecoder(label);
    return label;
  } catch {
    return "utf-8";
  }
}

function requestOnce(url: URL, signal: AbortSignal): Promise<Hop> {
  return new Promise<Hop>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(url, {
      method: "GET",
      agent: false, // fresh socket, never a shared/proxied agent
      lookup: safeLookup,
      signal,
      headers: {
        "user-agent": "snip-link-preview/1.0",
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        "accept-encoding": "gzip, deflate, br",
      },
    });

    request.on("error", (error) => reject(toSafeFetchError(error, signal)));
    // Belt and braces: whatever stage we are in (DNS, connect, body), abort ends it.
    signal.addEventListener(
      "abort",
      () => {
        reject(new SafeFetchError("timeout", "Timed out."));
        request.destroy();
      },
      { once: true },
    );

    request.on("response", (response) => {
      const status = response.statusCode ?? 0;

      if (REDIRECT_STATUSES.has(status)) {
        const location = response.headers.location;
        response.destroy();
        if (!location) return reject(new SafeFetchError("bad_status", "Redirect without Location."));
        return resolve({ kind: "redirect", location });
      }
      if (status < 200 || status >= 300) {
        response.destroy();
        return reject(new SafeFetchError("bad_status", `HTTP ${status}.`));
      }

      const contentType = String(response.headers["content-type"] ?? "");
      if (!/^\s*(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
        response.destroy();
        return reject(new SafeFetchError("not_html", `Not HTML (${contentType || "no type"}).`));
      }

      const encoding = String(response.headers["content-encoding"] ?? "identity").toLowerCase();
      let body: Readable = response;
      if (encoding === "gzip" || encoding === "x-gzip") body = response.pipe(zlib.createGunzip());
      else if (encoding === "deflate") body = response.pipe(zlib.createInflate());
      else if (encoding === "br") body = response.pipe(zlib.createBrotliDecompress());
      else if (encoding !== "identity") {
        response.destroy();
        return reject(new SafeFetchError("not_html", `Unsupported encoding ${encoding}.`));
      }

      const chunks: Buffer[] = [];
      let size = 0;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        const buffer = Buffer.concat(chunks, size);
        resolve({ kind: "page", html: new TextDecoder(charsetOf(contentType)).decode(buffer) });
      };

      body.on("data", (chunk: Buffer) => {
        if (done) return;
        const room = SAFE_FETCH_MAX_BYTES - size;
        const piece = chunk.length > room ? chunk.subarray(0, room) : chunk;
        chunks.push(piece);
        size += piece.length;
        if (size >= SAFE_FETCH_MAX_BYTES) {
          finish();
          body.destroy();
          response.destroy();
        }
      });
      body.on("end", finish);
      body.on("error", (error) => {
        if (!done) {
          done = true;
          reject(toSafeFetchError(error, signal));
        }
      });
      response.on("error", (error) => {
        if (!done) {
          done = true;
          reject(toSafeFetchError(error, signal));
        }
      });
    });

    request.end();
  });
}

/**
 * GET an HTML page with the SSRF guard. Resolves with the final URL and up to 64KB
 * of decoded HTML; rejects with SafeFetchError.
 */
export async function safeFetchHtml(
  input: string,
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<{ url: string; html: string }> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? SAFE_FETCH_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SafeFetchError("bad_url", "Not a valid URL.");
  }

  for (let redirects = 0; ; redirects++) {
    assertFetchableUrl(url);
    if (signal.aborted) throw new SafeFetchError("timeout", "Timed out.");
    const hop = await requestOnce(url, signal);
    if (hop.kind === "page") return { url: url.toString(), html: hop.html };
    if (redirects >= SAFE_FETCH_MAX_REDIRECTS) {
      throw new SafeFetchError("too_many_redirects", "Too many redirects.");
    }
    try {
      url = new URL(hop.location, url);
    } catch {
      throw new SafeFetchError("bad_url", "Bad redirect location.");
    }
  }
}
