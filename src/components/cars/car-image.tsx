"use client";

import { AppImage } from "@/components/ui/app-image";
import { useState } from "react";
import { cn } from "@/lib/cn";

export const CAR_IMAGE_PLACEHOLDER = "/images/car-placeholder.svg";

/**
 * Vehicle image that keeps its aspect ratio (4:3 cards, 16:9 gallery) and falls back to a
 * neutral placeholder when the image is missing or fails to load (SRS 7.1, 13.1).
 */
export function CarImage({
  src,
  alt,
  aspect = "4/3",
  sizes,
  eager = false,
  highPriority = false,
  className,
}: {
  src: string | null | undefined;
  alt: string;
  aspect?: "4/3" | "16/9";
  sizes: string;
  eager?: boolean;
  /** Fetch before other images: the likely Largest Contentful Paint element. */
  highPriority?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showPlaceholder = !src || failed;

  return (
    <div
      className={cn(
        "bg-navy-850 relative overflow-hidden",
        aspect === "4/3" ? "aspect-4/3" : "aspect-video",
        className,
      )}
    >
      <AppImage
        src={showPlaceholder ? CAR_IMAGE_PLACEHOLDER : src}
        alt={showPlaceholder ? "" : alt}
        fill
        sizes={sizes}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={highPriority ? "high" : undefined}
        onError={() => setFailed(true)}
        className="object-cover"
      />
    </div>
  );
}
