import { NextResponse, type NextRequest } from "next/server";
import { resolveCarRoute } from "@/lib/car-route-guard";
import { ADMIN_LOGIN, hasSessionCookie, loginHref } from "@/lib/session-config";

/** Path with no route: rewriting to it renders the not-found page with a 404 status. */
const NOT_FOUND_PATH = "/_not-found-car";

/**
 * Runs before rendering.
 * - /cars/:slug: real 308/404 status codes (see lib/car-route-guard.ts).
 * - /admin: an early redirect to sign-in when there is no session cookie at all. This
 *   is only a shortcut; every admin page and API verifies the session itself (FR-AUTH-004).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (pathname === ADMIN_LOGIN || pathname.startsWith(`${ADMIN_LOGIN}/`))
      return NextResponse.next();
    if (!hasSessionCookie(request.cookies.getAll().map((c) => c.name))) {
      const from = `${pathname}${request.nextUrl.search}`;
      return NextResponse.redirect(new URL(loginHref(from), request.url));
    }
    return NextResponse.next();
  }

  const decision = await resolveCarRoute(pathname.split("/")[2] ?? "");
  if (decision.kind === "redirect") {
    const url = request.nextUrl.clone();
    url.pathname = decision.location; // query string is kept
    return NextResponse.redirect(url, 308);
  }
  if (decision.kind === "not-found") {
    return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/cars/:slug", "/admin", "/admin/:path*"],
};
