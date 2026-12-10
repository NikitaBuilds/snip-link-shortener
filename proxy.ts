import type { NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Allowlist of pages that read the session. Everything else skips the proxy:
// short-link redirects (/<code>) stay fast with no auth work, and _next/*, images,
// favicon and other public/ files never match. `:path*` also matches the bare path.
// Add new session-reading routes here (and to the reserved codes migration).
export const config = {
  matcher: ["/", "/dashboard/:path*", "/report/:path*", "/auth/:path*"],
};
