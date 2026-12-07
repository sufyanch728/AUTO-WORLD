import { apiOk } from "@/lib/api";
import { logAdminError, parseAdminBody, revalidateCars, serviceError } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { changeCarStatus } from "@/services/admin-cars";
import { carStatusChangeSchema } from "@/validations/car";
import { log } from "@/lib/logger";

/**
 * Change status along an allowed transition and record it in history (FR-ADM-005, 007,
 * BR-017). 409 for a disallowed transition or a stale listing; 400 lists what is missing
 * before publishing. openTestDrives is set when the listing left Available (FR-ADM-012).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/admin/cars/[id]/status">) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;
  const { id } = await ctx.params;

  const body = await parseAdminBody(request, requestId, carStatusChangeSchema, 4096);
  if ("response" in body) return body.response;

  try {
    const result = await changeCarStatus(id, body.data, admin.id);
    if (result.kind !== "ok") return serviceError(requestId, result);
    revalidateCars();
    log.info("admin.car_status_changed", { requestId, carId: id, to: body.data.to });
    return apiOk(requestId, result.value);
  } catch (error) {
    return logAdminError("car status", error, requestId);
  }
}
