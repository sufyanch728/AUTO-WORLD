import { cloudinaryUrl } from "@/lib/cloudinary-url";

/** Small admin thumbnail: a resized Cloudinary image, or a local file as-is. */
export function thumbnailUrl(url: string, width = 320): string {
  return cloudinaryUrl(url, width) ?? url;
}
