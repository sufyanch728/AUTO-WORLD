import type { NextRequest } from "next/server";
import { apiError, apiOk, getRequestId } from "@/lib/api";
import { getSiteSettings } from "@/lib/site-settings";
import { searchInventory } from "@/services/inventory";
import { parseInventorySearchParams } from "@/validations/inventory";
import { log } from "@/lib/logger";

/**
 * GET /api/cars (SRS 7.3): public-eligible cars with search, filters, sort and pagination.
 * Invalid query values are ignored and page limits enforced (FR-CAT-010).
 */
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  try {
    const query = parseInventorySearchParams(request.nextUrl.searchParams);
    const settings = await getSiteSettings();
    const page = await searchInventory(query, settings.inventory.showSoldListings);
    return apiOk(requestId, page.cars, {
      meta: {
        page: page.page,
        pageSize: page.pageSize,
        total: page.total,
        totalPages: page.totalPages,
      },
    });
  } catch (error) {
    log.error("api.cars_failed", { requestId, error });
    return apiError(requestId, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }
}
