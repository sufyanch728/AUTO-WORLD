import mongoose from "mongoose";
import { publicStatuses, type CarStatus } from "@/config/constants";
import { carHref } from "@/config/inventory";
import { resolveSiteSettings } from "@/validations/site-settings";
import { connectToDatabase, isDatabaseConfigured } from "./db";
import { isValidSlug } from "./slug";

/**
 * HTTP status codes for vehicle detail URLs (FR-DETAIL-007, 008).
 *
 * With Cache Components the page's prerendered shell starts a 200 response before the
 * page can call notFound() or permanentRedirect() for a slug that was not prerendered, so
 * those only become a noindex page or a client-side redirect. Proxy runs before rendering,
 * so it answers a real 308 for an old slug and a real 404 for an unknown or hidden one.
 * The page keeps its own checks, so anything that passes here still renders correctly.
 */

export type CarRouteDecision =
  { kind: "pass" } | { kind: "redirect"; location: string } | { kind: "not-found" };

type SlugMatch = { slug: string; status: CarStatus } | null;

/** Pure decision: what to do with a request for `slug`, given what the database holds. */
export function decideCarRoute(
  slug: string,
  match: SlugMatch,
  showSoldListings: boolean,
): CarRouteDecision {
  if (!match || !publicStatuses(showSoldListings).includes(match.status)) {
    return { kind: "not-found" };
  }
  return match.slug === slug
    ? { kind: "pass" }
    : { kind: "redirect", location: carHref(match.slug) };
}

/** Takes the raw path segment; anything that is not a well-formed slug is a 404 without a lookup. */
export function parseSlugSegment(segment: string): string | null {
  try {
    const slug = decodeURIComponent(segment);
    return isValidSlug(slug) ? slug : null;
  } catch {
    return null;
  }
}

// A short per-instance memo keeps repeat visits off the database. Listing changes reach
// visitors within the TTL; admin writes (Phase 8) can call clearCarRouteCache().
const TTL_MS = 30_000;
const MAX_ENTRIES = 1000;
const memo = new Map<string, { at: number; decision: CarRouteDecision }>();

export function clearCarRouteCache(): void {
  memo.clear();
}

async function lookup(slug: string): Promise<CarRouteDecision> {
  await connectToDatabase();
  const db = mongoose.connection.db;
  if (!db) return { kind: "pass" };
  const [match, settings] = await Promise.all([
    db
      .collection<{ slug: string; status: CarStatus }>("cars")
      .findOne(
        { $or: [{ slug }, { previousSlugs: slug }] },
        { projection: { _id: 0, slug: 1, status: 1 } },
      ),
    db
      .collection("siteSettings")
      .findOne({ _id: "site" as never }, { projection: { inventory: 1 } }),
  ]);
  const { showSoldListings } = resolveSiteSettings(settings ?? {}).inventory;
  return decideCarRoute(slug, match, showSoldListings);
}

/** Never blocks the page: without a database, or if the lookup fails, the request passes. */
export async function resolveCarRoute(segment: string): Promise<CarRouteDecision> {
  const slug = parseSlugSegment(segment);
  if (slug === null) return { kind: "not-found" };
  if (!isDatabaseConfigured()) return { kind: "pass" };

  const cached = memo.get(slug);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.decision;

  try {
    const decision = await lookup(slug);
    if (memo.size >= MAX_ENTRIES) memo.delete(memo.keys().next().value!);
    memo.set(slug, { at: Date.now(), decision });
    return decision;
  } catch {
    return { kind: "pass" };
  }
}
