import { apiOk } from "@/lib/api";
import { logAdminError } from "@/lib/admin-api";
import { requireAdminApi } from "@/lib/admin-session";
import { getDashboardSummary } from "@/services/admin-dashboard";

/** Dashboard summary and recent activity (FR-ADM-001, 002). */
export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  try {
    return apiOk(requestId, await getDashboardSummary());
  } catch (error) {
    return logAdminError("dashboard", error, requestId);
  }
}
