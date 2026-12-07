import { NextResponse, type NextRequest } from "next/server";
import { resolveCarRoute } from "@/lib/car-route-guard";

/** Path with no route: rewriting to it renders the not-found page with a 404 status. */
const NOT_FOUND_PATH = "/_not-found-car";

export async function proxy(request: NextRequest) {
  const segment = request.nextUrl.pathname.split("/")[2] ?? "";
  const decision = await resolveCarRoute(segment);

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
  matcher: "/cars/:slug",
};
