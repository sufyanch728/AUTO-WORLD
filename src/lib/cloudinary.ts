import "server-only";
import { createHash } from "node:crypto";
import { UPLOAD_LIMITS, VIDEO_UPLOAD_LIMITS, type UploadKind } from "@/config/constants";
import { log } from "./logger";

/**
 * Cloudinary signed uploads (SRS 9.2, FR-ADM-006, BR-016, AC-011). Browsers upload
 * straight to Cloudinary with a short-lived signature from the server; the API secret
 * never leaves the server. When a listing is saved, every new image is looked up through
 * the Admin API, so its URL, size and format come from Cloudinary, not from the browser.
 */

export type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
};

export type UploadSignature = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
  uploadUrl: string;
  maxBytes: number;
};

/** An uploaded image as Cloudinary reports it. */
export type VerifiedImage = {
  publicId: string;
  url: string;
  width?: number;
  height?: number;
  format: string;
  bytes: number;
};

export type ImageLookup = (publicId: string) => Promise<VerifiedImage | null>;

const ALLOWED_FORMATS = UPLOAD_LIMITS.allowedFormats.join(",");

/** Null when Cloudinary is not configured: uploads are then unavailable, editing still works. */
export function getCloudinaryConfig(
  env: Record<string, string | undefined> = process.env,
): CloudinaryConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  const folder = (env.CLOUDINARY_UPLOAD_FOLDER?.trim() || "car-dealership/cars").replace(
    /^\/+|\/+$/g,
    "",
  );
  return { cloudName, apiKey, apiSecret, folder };
}

/**
 * Cloudinary's request signature: parameters sorted by name, joined as k=v with "&",
 * followed by the API secret, hashed with SHA-1.
 */
export function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const payload = Object.keys(params)
    .filter((k) => params[k] !== "" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1")
    .update(payload + apiSecret)
    .digest("hex");
}

/**
 * Cloudinary accepts a signed upload for one hour after its timestamp. Videos (the hero
 * background) go to Cloudinary's video endpoint with their own formats and size limit.
 */
export function createUploadSignature(
  config: CloudinaryConfig,
  nowMs: number,
  kind: UploadKind = "image",
): UploadSignature {
  const timestamp = Math.floor(nowMs / 1000);
  const limits = kind === "video" ? VIDEO_UPLOAD_LIMITS : UPLOAD_LIMITS;
  const allowedFormats = kind === "video" ? limits.allowedFormats.join(",") : ALLOWED_FORMATS;
  const params = { allowed_formats: allowedFormats, folder: config.folder, timestamp };
  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    folder: config.folder,
    allowedFormats,
    signature: signParams(params, config.apiSecret),
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${kind}/upload`,
    maxBytes: limits.maxBytes,
  };
}

/** Only images uploaded into this site's folder can be attached to a listing. */
export function isInUploadFolder(publicId: string, folder: string): boolean {
  return (
    publicId.startsWith(`${folder}/`) &&
    !publicId.includes("..") &&
    /^[\w\-/]+$/.test(publicId.slice(folder.length + 1))
  );
}

/** Checks a reported image against BR-016. Returns a reason when it is not acceptable. */
export function imageProblem(image: Pick<VerifiedImage, "format" | "bytes">): string | null {
  if (!(UPLOAD_LIMITS.allowedFormats as readonly string[]).includes(image.format.toLowerCase())) {
    return "Images must be JPEG, PNG, WebP or AVIF";
  }
  if (image.bytes > UPLOAD_LIMITS.maxBytes) return "Images must be 10 MB or smaller";
  return null;
}

const adminApi = (config: CloudinaryConfig) =>
  `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}`;

const basicAuth = (config: CloudinaryConfig) =>
  `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}`;

/** Looks an upload up through the Admin API. Null when it does not exist. */
export function cloudinaryImageLookup(config: CloudinaryConfig): ImageLookup {
  return async (publicId) => {
    if (!isInUploadFolder(publicId, config.folder)) return null;
    const path = publicId.split("/").map(encodeURIComponent).join("/");
    const response = await fetch(`${adminApi(config)}/resources/image/upload/${path}`, {
      headers: { Authorization: basicAuth(config) },
      cache: "no-store",
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Cloudinary lookup responded ${response.status}`);
    const r = (await response.json()) as {
      public_id: string;
      secure_url: string;
      width?: number;
      height?: number;
      format: string;
      bytes: number;
    };
    return {
      publicId: r.public_id,
      url: r.secure_url,
      width: r.width,
      height: r.height,
      format: r.format,
      bytes: r.bytes,
    };
  };
}

/**
 * Deletes images (removed from a listing or belonging to a deleted one). Failures are
 * logged, never thrown: the listing change has already been saved.
 */
export async function destroyImages(
  publicIds: string[],
  config: CloudinaryConfig | null = getCloudinaryConfig(),
): Promise<void> {
  if (!config) return;
  const ours = publicIds.filter((id) => isInUploadFolder(id, config.folder));
  await Promise.all(
    ours.map(async (publicId) => {
      const timestamp = Math.floor(Date.now() / 1000);
      const params = { invalidate: "true", public_id: publicId, timestamp };
      const body = new URLSearchParams({
        ...params,
        timestamp: String(timestamp),
        api_key: config.apiKey,
        signature: signParams(params, config.apiSecret),
      });
      try {
        const response = await fetch(`${adminApi(config)}/image/destroy`, { method: "POST", body });
        if (!response.ok) throw new Error(`responded ${response.status}`);
      } catch (error) {
        log.error("cloudinary.delete_failed", { error });
      }
    }),
  );
}
