import { after } from "next/server";
import { apiOk } from "@/lib/api";
import { logAdminError, parseAdminBody, serviceError } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { cloudinaryImageLookup, destroyImages, getCloudinaryConfig } from "@/lib/cloudinary";
import { createCar, listAdminCars } from "@/services/admin-cars";
import { adminCarListQuerySchema, adminCarSchema } from "@/validations/car";
import { log } from "@/lib/logger";

/** GET: every listing, including Draft and Archived (FR-ADM-013). POST: a new Draft (FR-ADM-003). */

export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = adminCarListQuerySchema.parse(params);
  try {
    const { items, meta, counts } = await listAdminCars(query);
    return apiOk(requestId, { items, counts }, { meta });
  } catch (error) {
    return logAdminError("car list", error, requestId);
  }
}

export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;

  const body = await parseAdminBody(request, requestId, adminCarSchema);
  if ("response" in body) return body.response;

  try {
    const config = getCloudinaryConfig();
    const result = await createCar(body.data, admin.id, config && cloudinaryImageLookup(config));
    if (result.kind !== "ok") {
      if (result.kind === "invalid" && result.discard?.length) {
        after(() => destroyImages(result.discard!, config));
      }
      return serviceError(requestId, result);
    }
    log.info("admin.car_created", { requestId, carId: result.value.id });
    return apiOk(requestId, result.value, { status: 201 });
  } catch (error) {
    return logAdminError("car create", error, requestId);
  }
}
