import type { NextRequest } from "next/server";
import { apiError, apiOk, getRequestId } from "@/lib/api";
import { getSiteSettings } from "@/lib/site-settings";
import { getCarBySlug } from "@/services/car-detail";
import { log } from "@/lib/logger";

/**
 * GET /api/cars/{slug} (SRS 7.3): one public-eligible car. A previous slug answers with a
 * permanent redirect (308) to the current one, which clients follow transparently; the
 * body also names the current slug. Anything else is 404.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/cars/[slug]">) {
  const requestId = getRequestId(request);
  try {
    const { slug } = await ctx.params;
    const settings = await getSiteSettings();
    const result = await getCarBySlug(slug, settings.inventory.showSoldListings);

    if (result.kind === "found") return apiOk(requestId, result.car);
    if (result.kind === "redirect") {
      return apiOk(
        requestId,
        { redirectTo: result.slug },
        {
          status: 308,
          headers: { Location: `/api/cars/${encodeURIComponent(result.slug)}` },
        },
      );
    }
    return apiError(requestId, "NOT_FOUND", "This vehicle is not available.");
  } catch (error) {
    log.error("api.car_detail_failed", { requestId, error });
    return apiError(requestId, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }
}
