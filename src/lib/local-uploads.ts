import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_LIMITS, VIDEO_UPLOAD_LIMITS } from "@/config/constants";
import type { ImageLookup, VerifiedImage } from "./cloudinary";
import { log } from "./logger";

/**
 * Development image store, used when Cloudinary is not configured: uploads are written to
 * public/uploads/cars and served by Next.js as static files. Never used in production,
 * where files on the server's disk are not durable (see getUploadBackend).
 *
 * Images are identified as "local/cars/<uuid>"; the file is "<uuid>.<ext>". The format
 * is read from the file's first bytes, never from its name or the browser's type.
 */

export const LOCAL_UPLOAD_FOLDER = "local/cars";
const PUBLIC_PATH = "/uploads/cars";
const ID = /^local\/cars\/([0-9a-f-]{36})$/;
const EXTENSIONS = ["jpg", "png", "webp", "avif"] as const;
type Extension = (typeof EXTENSIONS)[number];

// Development only: kept out of the production file trace, which would otherwise include
// the whole project (public/uploads among it) in the server bundle.
const directory = () =>
  path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", "cars");

export function isLocalUpload(publicId: string): boolean {
  return ID.test(publicId);
}

/** JPEG, PNG, WebP or AVIF by signature; null for anything else. */
export function sniffImageFormat(bytes: Uint8Array): Extension | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (ascii(1, 4) === "PNG" && bytes[0] === 0x89) return "png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(4, 8) === "ftyp" && /^avi[fs]$/.test(ascii(8, 12))) return "avif";
  return null;
}

/** MP4 or WebM by signature; null for anything else (AVIF shares MP4's container). */
export function sniffVideoFormat(bytes: Uint8Array): "mp4" | "webm" | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
    return "webm";
  if (ascii(4, 8) === "ftyp" && !/^avi[fs]$/.test(ascii(8, 12))) return "mp4";
  return null;
}

/** Saves a hero background video under public/uploads/videos. */
export async function saveLocalVideo(
  file: File,
): Promise<{ publicId: string; url: string; format: string; bytes: number } | { error: string }> {
  if (file.size === 0) return { error: "The file is empty." };
  if (file.size > VIDEO_UPLOAD_LIMITS.maxBytes) return { error: "Videos must be 50 MB or smaller" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffVideoFormat(bytes);
  if (!format) return { error: "Videos must be MP4 or WebM" };

  const id = randomUUID();
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", "videos");
  await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ path.join(dir, `${id}.${format}`), bytes);
  return {
    publicId: `local/videos/${id}`,
    url: `/uploads/videos/${id}.${format}`,
    format,
    bytes: bytes.length,
  };
}

/** Saves an upload. Returns the stored image, or a reason it was refused. */
export async function saveLocalUpload(file: File): Promise<VerifiedImage | { error: string }> {
  if (file.size === 0) return { error: "The file is empty." };
  if (file.size > UPLOAD_LIMITS.maxBytes) return { error: "Images must be 10 MB or smaller" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffImageFormat(bytes);
  if (!format) return { error: "Images must be JPEG, PNG, WebP or AVIF" };

  const id = randomUUID();
  await mkdir(/*turbopackIgnore: true*/ directory(), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ path.join(directory(), `${id}.${format}`), bytes);
  return {
    publicId: `${LOCAL_UPLOAD_FOLDER}/${id}`,
    url: `${PUBLIC_PATH}/${id}.${format}`,
    format,
    bytes: bytes.length,
  };
}

async function findFile(publicId: string): Promise<{ file: string; ext: Extension } | null> {
  const id = ID.exec(publicId)?.[1];
  if (!id) return null;
  for (const ext of EXTENSIONS) {
    const file = path.join(/*turbopackIgnore: true*/ directory(), `${id}.${ext}`);
    if (
      await stat(/*turbopackIgnore: true*/ file).then(
        (s) => s.isFile(),
        () => false,
      )
    )
      return { file, ext };
  }
  return null;
}

export const localImageLookup: ImageLookup = async (publicId) => {
  const found = await findFile(publicId);
  if (!found) return null;
  const id = ID.exec(publicId)![1];
  return {
    publicId,
    url: `${PUBLIC_PATH}/${id}.${found.ext}`,
    format: found.ext,
    bytes: (await stat(/*turbopackIgnore: true*/ found.file)).size,
  };
};

/** Deletes stored files; failures are logged, never thrown. */
export async function destroyLocalImages(publicIds: string[]): Promise<void> {
  await Promise.all(
    publicIds.filter(isLocalUpload).map(async (publicId) => {
      const found = await findFile(publicId);
      if (!found) return;
      await unlink(/*turbopackIgnore: true*/ found.file).catch((error) =>
        log.error("local_upload.delete_failed", { error }),
      );
    }),
  );
}
