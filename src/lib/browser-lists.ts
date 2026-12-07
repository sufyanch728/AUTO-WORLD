"use client";

import { useSyncExternalStore } from "react";
import { COMPARE_MAX } from "@/config/constants";
import type { ListKey } from "@/config/navigation";
import { isValidSlug } from "./slug";

/**
 * Compare and Favourites live in the visitor's browser as lists of listing slugs
 * (FR-COMP-006, FR-FAV-001, BR-012). Every write notifies open components in this tab;
 * other tabs follow through the storage event.
 */

export const LIST_STORAGE_KEYS: Record<ListKey, string> = {
  compare: "cd.compare",
  favourites: "cd.favourites",
};

export const LIST_LIMITS: Record<ListKey, number> = {
  compare: COMPARE_MAX, // BR-005
  favourites: 48,
};

export const LISTS_CHANGED_EVENT = "cd:lists-changed";

/** Unique, well-formed slugs from a stored JSON array; anything malformed reads as empty. */
export function parseStoredList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((v): v is string => typeof v === "string" && isValidSlug(v)))];
  } catch {
    return [];
  }
}

/** Kept for callers that only need a count. */
export function countStoredIds(raw: string | null): number {
  return parseStoredList(raw).length;
}

export function notifyListsChanged(): void {
  window.dispatchEvent(new Event(LISTS_CHANGED_EVENT));
}

function readRaw(key: ListKey): string | null {
  try {
    return window.localStorage.getItem(LIST_STORAGE_KEYS[key]);
  } catch {
    return null; // storage blocked (private mode, disabled cookies)
  }
}

export function readList(key: ListKey): string[] {
  return parseStoredList(readRaw(key));
}

/** Replaces a list. Returns false when the browser refuses to store it. */
export function writeList(key: ListKey, slugs: readonly string[]): boolean {
  const next = [...new Set(slugs.filter(isValidSlug))].slice(0, LIST_LIMITS[key]);
  try {
    window.localStorage.setItem(LIST_STORAGE_KEYS[key], JSON.stringify(next));
  } catch {
    return false;
  }
  notifyListsChanged();
  return true;
}

export type AddResult = "added" | "already" | "full" | "unavailable";

export function addToList(key: ListKey, slug: string): AddResult {
  const list = readList(key);
  if (list.includes(slug)) return "already";
  if (list.length >= LIST_LIMITS[key]) return "full"; // FR-COMP-002: blocked, not replaced
  return writeList(key, [...list, slug]) ? "added" : "unavailable";
}

export function removeFromList(key: ListKey, slug: string): void {
  writeList(
    key,
    readList(key).filter((s) => s !== slug),
  );
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(LISTS_CHANGED_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LISTS_CHANGED_EVENT, onChange);
  };
}

// useSyncExternalStore needs a stable snapshot: the same array while the stored text is unchanged.
const snapshots = new Map<ListKey, { raw: string | null; list: string[] }>();

function snapshot(key: ListKey): string[] {
  const raw = readRaw(key);
  const cached = snapshots.get(key);
  if (cached && cached.raw === raw) return cached.list;
  const list = parseStoredList(raw);
  snapshots.set(key, { raw, list });
  return list;
}

/** The stored slugs; null on the server and during hydration, before storage can be read. */
export function useList(key: ListKey): string[] | null {
  return useSyncExternalStore(
    subscribe,
    () => snapshot(key),
    () => null,
  );
}

/** Number of items in a list; 0 on the server and before hydration. */
export function useListCount(key: ListKey): number {
  return useList(key)?.length ?? 0;
}
