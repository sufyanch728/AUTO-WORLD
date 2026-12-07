import { apiError, apiOk } from "@/lib/api";
import { requireAdminApi } from "@/lib/admin-session";
import { createUploadSignature, getCloudinaryConfig } from "@/lib/cloudinary";

/**
 * Issue a Cloudinary upload signature (SRS 7.3, FR-ADM-006). The browser uploads the file
 * straight to Cloudinary; the API secret never leaves the server (AC-011).
 */
export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;

  const config = getCloudinaryConfig();
  if (!config) {
    return apiError(
      requestId,
      "INTERNAL_ERROR",
      "Image uploads are not set up. Add the Cloudinary settings to the server environment.",
    );
  }
  return apiOk(requestId, createUploadSignature(config, Date.now()), {
    headers: { "Cache-Control": "no-store" },
  });
}
