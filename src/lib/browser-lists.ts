"use client";

import { useSyncExternalStore } from "react";
import type { ListKey } from "@/config/navigation";

/**
 * Compare and Favourites live in the visitor's browser (SRS 5.5).
 * Phase 2 only reads the counts for the header; Phase 6 adds the add/remove actions,
 * which must call notifyListsChanged() after writing so open components update.
 */

export const LIST_STORAGE_KEYS: Record<ListKey, string> = {
  compare: "cd.compare",
  favourites: "cd.favourites",
};

export const LISTS_CHANGED_EVENT = "cd:lists-changed";

/** Counts unique string ids in a stored JSON array; anything malformed counts as empty. */
export function countStoredIds(raw: string | null): number {
  if (!raw) return 0;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return 0;
    return new Set(value.filter((v): v is string => typeof v === "string" && v !== "")).size;
  } catch {
    return 0;
  }
}

export function notifyListsChanged(): void {
  window.dispatchEvent(new Event(LISTS_CHANGED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(LISTS_CHANGED_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LISTS_CHANGED_EVENT, onChange);
  };
}

function readCount(key: ListKey): number {
  try {
    return countStoredIds(window.localStorage.getItem(LIST_STORAGE_KEYS[key]));
  } catch {
    return 0; // storage blocked (private mode, disabled cookies)
  }
}

/** Number of items in a list; 0 on the server and before hydration. */
export function useListCount(key: ListKey): number {
  return useSyncExternalStore(
    subscribe,
    () => readCount(key),
    () => 0,
  );
}
