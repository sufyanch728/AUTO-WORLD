import type { ImageLoader } from "next/image";
import { cloudinaryUrl } from "./cloudinary-url";

/**
 * Image delivery (SRS 9.2). Cloudinary images are resized and converted by Cloudinary
 * itself (responsive width, automatic format and quality), so they bypass the Next.js
 * optimizer. Every other image (uploads served from /uploads, seed files) goes through
 * the built-in optimizer, which resizes it and serves AVIF or WebP (next.config.ts).
 */

export { cloudinaryUrl };

export function isCloudinaryImage(src: string): boolean {
  return cloudinaryUrl(src, 1) !== null;
}

/** next/image loader for Cloudinary URLs; other sources are returned unchanged. */
const cloudinaryLoader: ImageLoader = ({ src, width, quality }) =>
  cloudinaryUrl(src, width, quality) ?? src;

export default cloudinaryLoader;
