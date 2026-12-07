"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ListKey } from "@/config/navigation";
import { listHref } from "@/config/lists";
import { track } from "@/lib/analytics";
import { removeFromList, useList, writeList } from "@/lib/browser-lists";

/**
 * Keeps a list page's URL and the browser's stored list in step (FR-COMP-006, FR-FAV-002).
 *
 * - Compare: a shared link (slugs in the URL) becomes this browser's comparison; with no
 *   slugs in the URL, the stored comparison is loaded into it.
 * - Favourites: the stored list always wins; the URL only carries it to the server.
 * - Either way, listings the server could not find (no longer public) are removed from
 *   storage and reported with ?removed=N.
 */
export function ListSync({
  list: key,
  requested,
  found,
}: {
  list: ListKey;
  /** Slugs in the current URL. */
  requested: string[];
  /** The requested slugs that are still public, in order. */
  found: string[];
}) {
  const router = useRouter();
  const stored = useList(key);
  const started = useRef(false);
  const foundKey = found.join(",");

  useEffect(() => {
    if (stored === null) return; // storage not readable yet (server render, hydration)
    const missing = requested.filter((s) => !found.includes(s));

    if (!started.current) {
      started.current = true;
      // A shared comparison link becomes this browser's comparison (once, on arrival).
      if (key === "compare" && requested.length > 0) {
        if (stored.join(",") !== foundKey) writeList(key, found);
        if (missing.length) router.replace(listHref(key, found, missing.length), { scroll: false });
        return;
      }
    }

    if (missing.length) {
      const kept = stored.filter((s) => !missing.includes(s));
      writeList(key, kept);
      router.replace(listHref(key, kept, missing.length), { scroll: false });
      return;
    }

    // Removals here or in another tab, or the first load of a stored list.
    if (stored.join(",") !== foundKey && stored.join(",") !== requested.join(",")) {
      router.replace(listHref(key, stored), { scroll: false });
    }
  }, [stored, key, requested, found, foundKey, router]);

  return null;
}

/**
 * Shows `children` (the empty state) only once the stored list is known to be empty, so
 * a visitor with saved cars sees a placeholder while their list loads instead of a
 * misleading "nothing here".
 */
export function EmptyListGate({
  list: key,
  requested,
  fallback,
  children,
}: {
  list: ListKey;
  requested: string[];
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  const stored = useList(key);
  const loading = stored === null || (requested.length === 0 && stored.length > 0);
  return loading ? fallback : children;
}

/** Removes one car from a list; ListSync then updates the page. */
export function RemoveFromListButton({
  list: key,
  car,
  className,
}: {
  list: ListKey;
  car: { id: string; slug: string; title: string };
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        removeFromList(key, car.slug);
        track(key === "compare" ? "remove_from_compare" : "remove_favourite", { carId: car.id });
      }}
      className={className}
      aria-label={`Remove ${car.title}`}
    >
      Remove
    </button>
  );
}
