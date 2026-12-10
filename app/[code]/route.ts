import { after, connection, type NextRequest } from "next/server";
import { createAdminClient, createPublicClient } from "@/utils/supabase/admin";
import { siteUrl } from "@/lib/site-url";

/** Link-preview fetchers and crawlers: they follow the redirect but aren't clicks. */
const BOT_UA =
  /bot|crawl|spider|preview|slack|facebookexternalhit|whatsapp|telegram|discord|linkedin|embedly|skype|vkshare|curl|wget/i;

type Device = "mobile" | "tablet" | "desktop";

/** Coarse device class from the user agent. Only the class is stored, never the UA. */
function deviceFrom(userAgent: string): Device {
  if (/ipad|tablet|kindle|silk|playbook|android(?!.*mobi)/i.test(userAgent)) return "tablet";
  if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini/i.test(userAgent)) return "mobile";
  return "desktop";
}

function referrerHost(request: NextRequest): string | null {
  const referer = request.headers.get("referer");
  if (!referer) return null;
  try {
    const host = new URL(referer).hostname;
    return host === request.nextUrl.hostname ? null : host;
  } catch {
    return null;
  }
}

/**
 * A two-segment path no route matches, so Next renders app/not-found.tsx for it
 * with status 404. Constant, so the code never ends up in the internal URL.
 */
const NOT_FOUND_PATH = "/_nf/missing";

/**
 * The friendly 404 page for a code that doesn't resolve. notFound() in a route
 * handler only sets the status (empty body), and NextResponse.rewrite() throws in
 * route handlers, so fetch the rendered not-found page and return it as a 404.
 * Only runs on a miss: the redirect path never pays for it.
 */
async function notFoundPage(): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store" };
  // Our own origin from SITE_URL, never request.nextUrl.origin: that comes from
  // the Host header, so a forged Host would make the server fetch any origin.
  const origin = siteUrl();
  if (origin) {
    try {
      const page = await fetch(new URL(NOT_FOUND_PATH, origin), {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
      });
      const type = page.headers.get("content-type") ?? "";
      if (page.status === 404 && type.startsWith("text/html")) {
        return new Response(page.body, {
          status: 404,
          headers: { ...headers, "Content-Type": type },
        });
      }
      await page.body?.cancel();
    } catch (error) {
      console.error("not-found page fetch failed", error);
    }
  }
  return new Response("Not found", {
    status: 404,
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(request: NextRequest, ctx: RouteContext<"/[code]">) {
  await connection();
  const { code } = await ctx.params;

  const { data: url, error } = await createPublicClient().rpc("resolve_link", {
    p_code: code,
  });
  if (error) console.error("resolve_link failed", error);
  if (typeof url !== "string") return notFoundPage();

  // Older rows may hold non-ASCII (an IDN host or a raw path), which a Location
  // header can't carry. Normalise to ASCII; an unparseable URL is treated as a miss.
  let location: string;
  try {
    location = new URL(url).href;
  } catch {
    return notFoundPage();
  }

  const userAgent = request.headers.get("user-agent") ?? "";
  if (request.method === "GET" && !BOT_UA.test(userAgent)) {
    const referrer = referrerHost(request);
    const country = request.headers.get("x-vercel-ip-country");
    const device = deviceFrom(userAgent);
    // Runs after the redirect is sent, so logging never slows the visitor down.
    after(async () => {
      const { error } = await createAdminClient().rpc("record_click", {
        p_code: code,
        p_referrer: referrer,
        p_country: country,
        p_device: device,
      });
      if (error) console.error("record_click failed", error);
    });
  }

  // 307, not 301/308: browsers cache permanent redirects, which would skip
  // click counting and ignore later edits or deactivation.
  return new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
}
