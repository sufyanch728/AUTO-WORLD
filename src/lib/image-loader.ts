"use client";

/**
 * next/image loader (SRS 9.2: Cloudinary transformation and delivery).
 * Cloudinary URLs get responsive width, automatic format and quality transformations;
 * any other source (local files under /public) is returned unchanged with a width hint.
 * SVGs never reach a loader: next/image serves them unoptimized.
 */

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export function cloudinaryUrl(src: string, width: number, quality?: number): string | null {
  const match = CLOUDINARY_UPLOAD.exec(src);
  if (!match) return null;
  const [, prefix, rest] = match;
  const transform = ["f_auto", `q_${quality ?? "auto"}`, `w_${width}`, "c_limit"].join(",");
  return `${prefix}${transform}/${rest}`;
}

export default function imageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  return cloudinaryUrl(src, width, quality) ?? `${src}${src.includes("?") ? "&" : "?"}w=${width}`;
}
