import { apiError, apiOk } from "@/lib/api";
import { leadError, logAdminError, parseAdminBody } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { deleteEnquiry, getEnquiry, updateEnquiry } from "@/services/admin-leads";
import { enquiryUpdateSchema } from "@/validations/admin-leads";
import { log } from "@/lib/logger";

type Context = RouteContext<"/api/admin/enquiries/[id]">;

const GONE = "This enquiry no longer exists.";

export async function GET(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  try {
    const enquiry = await getEnquiry(id);
    return enquiry ? apiOk(guard.requestId, enquiry) : apiError(guard.requestId, "NOT_FOUND", GONE);
  } catch (error) {
    return logAdminError("enquiry read", error, guard.requestId);
  }
}

/** Change status and/or the internal note (FR-CRM-003, 007). */
export async function PATCH(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { admin, requestId } = guard;
  const { id } = await ctx.params;

  const body = await parseAdminBody(request, requestId, enquiryUpdateSchema, 8192);
  if ("response" in body) return body.response;
  try {
    const result = await updateEnquiry(id, body.data, admin.id);
    if (result.kind !== "ok") return leadError(requestId, result, GONE);
    if (result.value.changedTo) {
      log.info("admin.enquiry_status_changed", { requestId, id, to: result.value.changedTo });
    }
    return apiOk(requestId, result.value.enquiry);
  } catch (error) {
    return logAdminError("enquiry update", error, requestId);
  }
}

/** Permanently delete an enquiry (FR-CRM-010). The UI asks for confirmation first. */
export async function DELETE(request: Request, ctx: Context) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const { id } = await ctx.params;
  try {
    if (!(await deleteEnquiry(id))) return apiError(requestId, "NOT_FOUND", GONE);
    log.info("admin.enquiry_deleted", { requestId, id });
    return apiOk(requestId, { deleted: true });
  } catch (error) {
    return logAdminError("enquiry delete", error, requestId);
  }
}
