import { apiError } from "@/lib/api";
import { requireAdminApi } from "@/lib/admin-session";
import { saveLocalUpload, saveLocalVideo } from "@/lib/local-uploads";
import { log } from "@/lib/logger";
import { getUploadBackend } from "@/lib/uploads";

/**
 * Development upload target, used when Cloudinary is not configured. It takes the same
 * multipart form the browser would send to Cloudinary and answers in Cloudinary's shape
 * ({ public_id, secure_url }), so the image fields work unchanged. Never in production.
 */
export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { requestId } = guard;

  if (getUploadBackend()?.kind !== "local") {
    return apiError(requestId, "NOT_FOUND", "Local uploads are not available.");
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return apiError(requestId, "VALIDATION_ERROR", "Choose a file to upload.");
  }

  try {
    const video = new URL(request.url).searchParams.get("kind") === "video";
    const saved = video ? await saveLocalVideo(file) : await saveLocalUpload(file);
    if ("error" in saved) return apiError(requestId, "VALIDATION_ERROR", saved.error);
    return Response.json(
      {
        public_id: saved.publicId,
        secure_url: saved.url,
        format: saved.format,
        bytes: saved.bytes,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    log.error("local_upload.failed", { requestId, error });
    return apiError(requestId, "INTERNAL_ERROR", "The file could not be saved.");
  }
}
