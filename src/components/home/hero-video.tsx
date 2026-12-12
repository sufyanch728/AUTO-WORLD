"use client";

import { useEffect, useRef } from "react";
import { InlineScript } from "@/components/ui/inline-script";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

type NetworkInformation = EventTarget & { saveData?: boolean; effectiveType?: string };
const connection = () => (navigator as Navigator & { connection?: NetworkInformation }).connection;

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  connection()?.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
    connection()?.removeEventListener("change", onChange);
  };
}

/** No video for reduced motion, Data Saver, or a slow (2G/3G-class) connection. */
function shouldSkipVideo(): boolean {
  if (window.matchMedia(REDUCED_MOTION).matches) return true;
  const net = connection();
  return Boolean(net?.saveData) || /(^|-)(2g|3g)$/.test(net?.effectiveType ?? "");
}

/**
 * Starts the download while the HTML is still being parsed, instead of after hydration.
 * Runs right after the video element; the skip rules must match shouldSkipVideo. The URL
 * is read from the element, so nothing is interpolated into the script.
 */
const EARLY_START = `(function(){
var v=document.currentScript.previousElementSibling,n=navigator.connection||{};
if(matchMedia("${REDUCED_MOTION}").matches||n.saveData||/(^|-)(2g|3g)$/.test(n.effectiveType||""))return;
v.muted=true;
v.addEventListener("canplay",function(){v.dataset.ready=""},{once:true});
v.src=v.dataset.src;
})()`;

/**
 * Optional background video over the hero image (FR-HOME-003). The server sends it without
 * a src; the script above adds one, and the effect below does so on client-side navigation.
 * With reduced motion, Data Saver, a slow connection or a load error it stays empty and
 * transparent, so the image underneath shows. Render it with key={src} so a new URL starts
 * clean.
 */
export function HeroVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    const show = () => {
      video.dataset.ready = "";
    };
    const hide = () => {
      delete video.dataset.ready;
    };
    const update = () => {
      if (shouldSkipVideo()) {
        if (!video.hasAttribute("src")) return;
        hide();
        video.removeAttribute("src");
        video.load(); // Drops the current download.
      } else if (!video.hasAttribute("src")) {
        video.muted = true;
        video.src = src;
      }
    };

    video.addEventListener("canplay", show);
    video.addEventListener("error", hide);
    // The early script may have got here first.
    if (video.error) hide();
    else if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) show();
    update();
    const unsubscribe = subscribe(update);
    return () => {
      unsubscribe();
      video.removeEventListener("canplay", show);
      video.removeEventListener("error", hide);
    };
  }, [src]);

  return (
    <>
      <video
        ref={ref}
        data-src={src}
        aria-hidden
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        // The early script sets src and data-ready before React hydrates.
        suppressHydrationWarning
        className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-300 data-ready:opacity-100"
      />
      <InlineScript html={EARLY_START} />
    </>
  );
}
