import { after } from "next/server";
import { apiError, apiOk } from "@/lib/api";
import { logAdminError, parseAdminBody, revalidateCars, serviceError } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { cloudinaryImageLookup, destroyImages, getCloudinaryConfig } from "@/lib/cloudinary";
import { deleteCar, getAdminCar, updateCar, countOpenTestDrives } from "@/services/admin-cars";
import { adminCarUpdateSchema } from "@/validations/car";
import { log } from "@/lib/logger";

type Context = RouteContext<"/api/admin/cars/[id]">;

/** Any listing, including Draft (edit and preview). */
export async function GET(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const { id } = await ctx.params;

  try {
    const car = await getAdminCar(id);
    if (!car) return apiError(requestId, "NOT_FOUND", "This listing no longer exists.");
    return apiOk(requestId, { ...car, openTestDrives: await countOpenTestDrives(id) });
  } catch (error) {
    return logAdminError("car read", error, requestId);
  }
}

/** Update fields; requires the updatedAt value last read, 409 if stale (FR-ADM-014). */
export async function PATCH(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const { id } = await ctx.params;

  const body = await parseAdminBody(request, requestId, adminCarUpdateSchema);
  if ("response" in body) return body.response;

  try {
    const config = getCloudinaryConfig();
    const result = await updateCar(id, body.data, config && cloudinaryImageLookup(config));
    if (result.kind !== "ok") {
      if (result.kind === "invalid" && result.discard?.length) {
        after(() => destroyImages(result.discard!, config));
      }
      return serviceError(requestId, result);
    }
    const { car, removedImages } = result.value;
    revalidateCars();
    if (removedImages.length) after(() => destroyImages(removedImages, config));
    log.info("admin.car_updated", { requestId, carId: id });
    return apiOk(requestId, car);
  } catch (error) {
    return logAdminError("car update", error, requestId);
  }
}

/** Hard delete when nothing links to the listing, otherwise archive (FR-ADM-010, BR-011). */
export async function DELETE(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;
  const { id } = await ctx.params;

  try {
    const result = await deleteCar(id, admin.id);
    if (result.kind !== "ok") return serviceError(requestId, result);
    revalidateCars();
    const outcome = result.value;
    if (outcome.result === "deleted" && outcome.images.length) {
      after(() => destroyImages(outcome.images));
    }
    log.info(`admin.car_${outcome.result}`, { requestId, carId: id });
    return apiOk(requestId, { result: outcome.result });
  } catch (error) {
    return logAdminError("car delete", error, requestId);
  }
}
