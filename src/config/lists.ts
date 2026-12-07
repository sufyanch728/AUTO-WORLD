import { COMPARE_MAX } from "./constants";
import type { ListKey } from "./navigation";

/**
 * URLs for the browser-stored lists (FR-COMP-006, FR-FAV-002). The page URL carries the
 * slugs (?cars=a,b) so the server can render the cars and a comparison can be shared;
 * ?removed=N reports listings that were dropped because they are no longer public.
 */

export const LIST_PATHS: Record<ListKey, string> = {
  compare: "/compare",
  favourites: "/favourites",
};
export const LIST_URL_LIMITS: Record<ListKey, number> = { compare: COMPARE_MAX, favourites: 48 };
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function parseListParam(value: string | string[] | undefined, max: number): string[] {
  const raw = Array.isArray(value) ? value.join(",") : (value ?? "");
  const slugs = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length <= 100 && SLUG.test(s));
  return [...new Set(slugs)].slice(0, max);
}

export function parseRemovedParam(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 && n <= 100 ? n : 0;
}

export function listHref(key: ListKey, slugs: readonly string[], removed = 0): string {
  const params = new URLSearchParams();
  if (slugs.length) params.set("cars", slugs.join(","));
  if (removed > 0) params.set("removed", String(removed));
  const qs = params.toString().replace(/%2C/g, ",");
  return qs ? `${LIST_PATHS[key]}?${qs}` : LIST_PATHS[key];
}
