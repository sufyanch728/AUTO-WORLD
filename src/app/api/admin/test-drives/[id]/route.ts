import { after } from "next/server";
import { apiError, apiOk } from "@/lib/api";
import { leadError, logAdminError, parseAdminBody } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { notifyTestDriveStatus } from "@/lib/lead-notifications";
import { getSiteSettings } from "@/lib/site-settings";
import { deleteTestDrive, getTestDrive, updateTestDrive } from "@/services/admin-leads";
import { testDriveUpdateSchema } from "@/validations/admin-leads";
import { log } from "@/lib/logger";

type Context = RouteContext<"/api/admin/test-drives/[id]">;

const GONE = "This test-drive request no longer exists.";

export async function GET(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  try {
    const settings = await getSiteSettings();
    const drive = await getTestDrive(id, settings.testDrivePolicy.slotMinutes);
    return drive ? apiOk(guard.requestId, drive) : apiError(guard.requestId, "NOT_FOUND", GONE);
  } catch (error) {
    return logAdminError("test-drive read", error, guard.requestId);
  }
}

/**
 * Change status and/or note (FR-CRM-006 to 009). Confirming over another Confirmed request
 * for the same car returns 409 with an `overlap` warning until confirmOverlap is sent; the
 * response lists any overlaps that were accepted. The customer is emailed after a
 * confirmation, rejection or cancellation when email is configured (UC-06).
 */
export async function PATCH(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;
  const { id } = await ctx.params;

  const body = await parseAdminBody(request, requestId, testDriveUpdateSchema, 8192);
  if ("response" in body) return body.response;
  try {
    const settings = await getSiteSettings();
    const result = await updateTestDrive(id, body.data, admin.id, {
      slotMinutes: settings.testDrivePolicy.slotMinutes,
    });
    if (result.kind !== "ok") return leadError(requestId, result, GONE);

    const { testDrive, changedTo, overlaps } = result.value;
    if (changedTo) {
      log.info("admin.test_drive_status_changed", { requestId, id, to: changedTo });
      if (testDrive.email && testDrive.car) {
        const notice = {
          name: testDrive.name,
          email: testDrive.email,
          phone: testDrive.phone,
          requestedAt: new Date(testDrive.requestedAt),
          timezone: testDrive.timezone,
          carSnapshot: { title: testDrive.car.title, slug: testDrive.car.slug },
        };
        after(() => notifyTestDriveStatus(notice, changedTo, settings));
      }
    }
    return apiOk(requestId, { ...testDrive, acceptedOverlaps: overlaps });
  } catch (error) {
    return logAdminError("test-drive update", error, requestId);
  }
}

/** Permanently delete a test-drive request (FR-CRM-010). */
export async function DELETE(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const { id } = await ctx.params;
  try {
    if (!(await deleteTestDrive(id))) return apiError(requestId, "NOT_FOUND", GONE);
    log.info("admin.test_drive_deleted", { requestId, id });
    return apiOk(requestId, { deleted: true });
  } catch (error) {
    return logAdminError("test-drive delete", error, requestId);
  }
}
