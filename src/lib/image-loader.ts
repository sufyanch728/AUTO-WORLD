"use client";

import { cloudinaryUrl } from "./cloudinary-url";

/**
 * next/image loader (SRS 9.2: Cloudinary transformation and delivery).
 * Cloudinary URLs get responsive width, automatic format and quality transformations;
 * any other source (local files under /public) is returned unchanged with a width hint.
 * SVGs never reach a loader: next/image serves them unoptimized.
 */

export { cloudinaryUrl };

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
