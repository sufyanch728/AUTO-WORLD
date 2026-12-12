import "server-only";
import {
  cloudinaryImageLookup,
  destroyImages,
  getCloudinaryConfig,
  type ImageLookup,
} from "./cloudinary";
import { destroyLocalImages, isLocalUpload, localImageLookup } from "./local-uploads";

/**
 * Where uploaded images live: Cloudinary when it is configured (always, in production);
 * otherwise, in development only, files under public/uploads (src/lib/local-uploads.ts).
 * Null when neither is available: editing still works, but new images cannot be added.
 */
export type UploadBackend = { kind: "cloudinary" | "local"; lookup: ImageLookup };

export function getUploadBackend(
  env: Record<string, string | undefined> = process.env,
): UploadBackend | null {
  const cloudinary = getCloudinaryConfig(env);
  if (cloudinary) return { kind: "cloudinary", lookup: cloudinaryImageLookup(cloudinary) };
  if (env.NODE_ENV !== "production") return { kind: "local", lookup: localImageLookup };
  return null;
}

/** Deletes images wherever each one is stored. Failures are logged, never thrown. */
export async function destroyUploads(publicIds: string[]): Promise<void> {
  await Promise.all([
    destroyLocalImages(publicIds.filter(isLocalUpload)),
    destroyImages(publicIds.filter((id) => !isLocalUpload(id))),
  ]);
}
