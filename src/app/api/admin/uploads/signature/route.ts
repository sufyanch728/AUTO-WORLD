import { apiError, apiOk } from "@/lib/api";
import { requireAdminApi } from "@/lib/admin-session";
import { UPLOAD_LIMITS, VIDEO_UPLOAD_LIMITS, type UploadKind } from "@/config/constants";
import { createUploadSignature, getCloudinaryConfig } from "@/lib/cloudinary";
import { LOCAL_UPLOAD_FOLDER } from "@/lib/local-uploads";
import { getUploadBackend } from "@/lib/uploads";

/**
 * Issue a Cloudinary upload signature (SRS 7.3, FR-ADM-006). The browser uploads the file
 * straight to Cloudinary; the API secret never leaves the server (AC-011). In development
 * without Cloudinary, the same shape points the browser at the local upload route.
 */
export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;
  const kind: UploadKind =
    new URL(request.url).searchParams.get("kind") === "video" ? "video" : "image";
  const limits = kind === "video" ? VIDEO_UPLOAD_LIMITS : UPLOAD_LIMITS;

  const config = getCloudinaryConfig();
  if (!config && getUploadBackend()?.kind === "local") {
    return apiOk(
      requestId,
      {
        cloudName: "local",
        apiKey: "local",
        timestamp: Math.floor(Date.now() / 1000),
        folder: LOCAL_UPLOAD_FOLDER,
        allowedFormats: limits.allowedFormats.join(","),
        signature: "local",
        uploadUrl: `/api/admin/uploads/local?kind=${kind}`,
        maxBytes: limits.maxBytes,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!config) {
    return apiError(
      requestId,
      "INTERNAL_ERROR",
      "Image uploads are not set up. Add the Cloudinary settings to the server environment.",
    );
  }
  return apiOk(requestId, createUploadSignature(config, Date.now(), kind), {
    headers: { "Cache-Control": "no-store" },
  });
}
