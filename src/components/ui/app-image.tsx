"use client";

import Image, { type ImageProps } from "next/image";
import cloudinaryLoader, { isCloudinaryImage } from "@/lib/image-loader";

/**
 * next/image with the right optimizer for the source: Cloudinary transforms its own URLs;
 * local files use the built-in optimizer (resized, AVIF/WebP). A client component so
 * Server Components can use it without passing the loader function across the boundary.
 */
export function AppImage(props: ImageProps) {
  const cloudinary = typeof props.src === "string" && isCloudinaryImage(props.src);
  // eslint-disable-next-line jsx-a11y/alt-text -- alt is required by ImageProps and passed through
  return <Image {...props} loader={cloudinary ? cloudinaryLoader : undefined} />;
}
