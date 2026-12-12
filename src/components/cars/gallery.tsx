"use client";

import { AppImage } from "@/components/ui/app-image";
import { useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { PublicCarImage } from "@/services/cars";
import { CarImage } from "./car-image";

/**
 * Image gallery (FR-DETAIL-003): primary image first, selectable thumbnails, previous and
 * next buttons, arrow keys and touch swipe. Images keep a 16:9 frame (SRS 7.1).
 */
export function Gallery({ images, title }: { images: PublicCarImage[]; title: string }) {
  const [index, setIndex] = useState(0);
  const swipeStart = useRef<number | null>(null);
  const count = images.length;
  const current = images[index];

  if (count === 0) {
    return (
      <CarImage
        src={null}
        alt=""
        aspect="16/9"
        sizes="(min-width: 1024px) 60vw, 100vw"
        className="rounded-card"
      />
    );
  }

  const go = (to: number) => setIndex(((to % count) + count) % count);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={`${title} photos`}
      className="space-y-3"
    >
      <div
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(index + 1);
          else if (e.key === "ArrowLeft") go(index - 1);
          else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") swipeStart.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeStart.current === null) return;
          const dx = e.clientX - swipeStart.current;
          swipeStart.current = null;
          if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
        }}
        className="rounded-card group relative touch-pan-y overflow-hidden"
        aria-label={`Image ${index + 1} of ${count}. Use the arrow keys to change image.`}
      >
        <CarImage
          key={current?.url}
          src={current?.url}
          alt={current?.alt ?? title}
          aspect="16/9"
          sizes="(min-width: 1024px) 60vw, 100vw"
          eager={index === 0}
          highPriority={index === 0}
        />
        {count > 1 && (
          <>
            <ArrowButton direction="previous" onClick={() => go(index - 1)} />
            <ArrowButton direction="next" onClick={() => go(index + 1)} />
            <p
              aria-live="polite"
              className="bg-ink-950/75 absolute right-3 bottom-3 rounded-full px-3 py-1 text-xs font-medium tabular-nums backdrop-blur"
            >
              {index + 1} / {count}
            </p>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Choose an image">
          {images.map((img, i) => (
            <li key={img.url} className="shrink-0">
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Show image ${i + 1} of ${count}`}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "bg-navy-850 relative block aspect-4/3 w-24 overflow-hidden rounded-lg border-2 transition sm:w-28",
                  i === index
                    ? "border-electric-500"
                    : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <AppImage src={img.url} alt="" fill sizes="112px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ArrowButton({
  direction,
  onClick,
}: {
  direction: "previous" | "next";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${direction === "next" ? "Next" : "Previous"} image`}
      className={cn(
        "bg-ink-950/70 text-text hover:bg-ink-950 absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full backdrop-blur transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
        direction === "next" ? "right-3" : "left-3",
      )}
    >
      <span aria-hidden className="text-lg">
        {direction === "next" ? "→" : "←"}
      </span>
    </button>
  );
}
