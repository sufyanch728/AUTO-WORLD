import { apiOk } from "@/lib/api";
import { logAdminError } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { getSiteSettings } from "@/lib/site-settings";
import { listEnquiries } from "@/services/admin-leads";
import { enquiryListQuerySchema } from "@/validations/admin-leads";

/** List, filter and search enquiries, newest first (FR-CRM-001, 002). */
export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const query = enquiryListQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  try {
    const { regional } = await getSiteSettings();
    const { items, meta, counts } = await listEnquiries(query, regional);
    return apiOk(requestId, { items, counts }, { meta });
  } catch (error) {
    return logAdminError("enquiry list", error, requestId);
  }
}
