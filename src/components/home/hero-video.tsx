"use client";

import { useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Optional background video over the hero image (FR-HOME-003). Not rendered on the server,
 * when reduced motion is requested, or after a load error; the image underneath stays.
 * Render it with key={src} so a new URL starts from a clean state.
 */
export function HeroVideo({ src }: { src: string }) {
  // Server snapshot is "reduced" so no video markup is sent before hydration.
  const reduced = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  if (reduced || failed) return null;

  return (
    <video
      aria-hidden
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      onCanPlay={() => setReady(true)}
      onError={() => setFailed(true)}
      className={cn(
        "absolute inset-0 size-full object-cover transition-opacity duration-700",
        ready ? "opacity-100" : "opacity-0",
      )}
    >
      <source src={src} onError={() => setFailed(true)} />
    </video>
  );
}
