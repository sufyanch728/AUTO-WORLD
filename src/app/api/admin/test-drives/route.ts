import { apiOk } from "@/lib/api";
import { logAdminError } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { getSiteSettings } from "@/lib/site-settings";
import { listTestDrives } from "@/services/admin-leads";
import { testDriveListQuerySchema } from "@/validations/admin-leads";

/** List, filter and search test-drive requests (FR-CRM-005, FR-ADM-012 flags). */
export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const query = testDriveListQuerySchema.parse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  try {
    const { regional } = await getSiteSettings();
    const { items, meta, counts } = await listTestDrives(query, regional);
    return apiOk(requestId, { items, counts }, { meta });
  } catch (error) {
    return logAdminError("test-drive list", error, requestId);
  }
}
