import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { PipelineStage } from "mongoose";
import { publicStatuses, type CarStatus } from "@/config/constants";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/db";
import { Car, type CarDoc } from "@/models";
import { log } from "@/lib/logger";

/**
 * Public car reads (SRS 9.4: public queries return only public-eligible listings).
 * Results are plain objects with public fields only: stock numbers, status history and
 * other internal fields never leave this module.
 */

/** Revalidate after any car write (Phase 8). */
export const CARS_TAG = "cars";

/** Featured sections show only these statuses, whatever showSoldListings says (BR-002). */
const FEATURED_STATUSES: CarStatus[] = ["Available", "Reserved"];

export type PublicCarImage = { url: string; alt: string; width?: number; height?: number };

export type PublicCarSummary = {
  id: string;
  slug: string;
  title: string;
  brand?: string;
  model?: string;
  year?: number;
  price?: number;
  mileage?: number;
  condition?: string;
  fuelType?: string;
  transmission?: string;
  bodyType?: string;
  status: CarStatus;
  image: PublicCarImage | null;
};

export type FacetCount = { value: string; count: number };
export type InventoryFacets = { total: number; brands: FacetCount[]; bodyTypes: FacetCount[] };

const SUMMARY_FIELDS = {
  slug: 1,
  title: 1,
  brand: 1,
  model: 1,
  year: 1,
  price: 1,
  mileage: 1,
  condition: 1,
  fuelType: 1,
  transmission: 1,
  bodyType: 1,
  status: 1,
  images: 1,
} as const;

type SummarySource = Pick<CarDoc, keyof typeof SUMMARY_FIELDS> & { _id: { toString(): string } };

const orUndefined = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

export function toPublicSummary(doc: SummarySource): PublicCarSummary {
  const images = [...(doc.images ?? [])];
  const primary = images.find((i) => i.isPrimary) ?? images.sort((a, b) => a.order - b.order)[0];
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    title: doc.title,
    brand: orUndefined(doc.brand),
    model: orUndefined(doc.model),
    year: orUndefined(doc.year),
    price: orUndefined(doc.price),
    mileage: orUndefined(doc.mileage),
    condition: orUndefined(doc.condition),
    fuelType: orUndefined(doc.fuelType),
    transmission: orUndefined(doc.transmission),
    bodyType: orUndefined(doc.bodyType),
    status: doc.status as CarStatus,
    image: primary
      ? {
          url: primary.url,
          alt: primary.alt || doc.title,
          width: orUndefined(primary.width),
          height: orUndefined(primary.height),
        }
      : null,
  };
}

/**
 * Runs a database read inside a "use cache" scope. Without a database (CI builds) it
 * returns the fallback. When the read fails it returns the fallback, cached only briefly,
 * unless `rethrow` is set (pages where a fallback would be misleading, such as a 404).
 */
export async function readOrFallback<T>(
  fallback: T,
  read: () => Promise<T>,
  { rethrow = false }: { rethrow?: boolean } = {},
): Promise<T> {
  if (!isDatabaseConfigured()) {
    cacheLife("max");
    return fallback;
  }
  try {
    await connectToDatabase();
    const result = await read();
    cacheLife("hours");
    return result;
  } catch (error) {
    log.error("cars.read_failed", { error });
    if (rethrow) throw error;
    cacheLife("minutes");
    return fallback;
  }
}

export { SUMMARY_FIELDS, type SummarySource };

/**
 * Featured vehicles (FR-HOME-004): featured, Available or Reserved, ordered by featured
 * order (unset last) and then newest published, limited to featuredLimit.
 */
export function featuredCarsPipeline(limit: number): PipelineStage[] {
  return [
    { $match: { featured: true, status: { $in: FEATURED_STATUSES } } },
    { $addFields: { _order: { $ifNull: ["$featuredOrder", Number.MAX_SAFE_INTEGER] } } },
    { $sort: { _order: 1, publishedAt: -1, _id: 1 } },
    { $limit: Math.max(1, Math.min(Math.trunc(limit) || 1, 24)) },
    { $project: SUMMARY_FIELDS },
  ];
}

export async function getFeaturedCars(limit: number): Promise<PublicCarSummary[]> {
  "use cache";
  cacheTag(CARS_TAG);

  return readOrFallback([], async () => {
    const docs = await Car.aggregate<SummarySource>(featuredCarsPipeline(limit));
    return docs.map(toPublicSummary);
  });
}

type FacetRow = { _id: string; count: number };
export type FacetsAggregate = {
  total: Array<{ n: number }>;
  brands: FacetRow[];
  bodyTypes: FacetRow[];
};

/** Brands and body types present in public-eligible inventory, with counts (FR-HOME-006). */
export function inventoryFacetsPipeline(showSoldListings: boolean): PipelineStage[] {
  const countBy = (field: string): PipelineStage.FacetPipelineStage[] => [
    { $match: { [field]: { $nin: [null, ""] } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ];
  return [
    { $match: { status: { $in: publicStatuses(showSoldListings) } } },
    {
      $facet: {
        total: [{ $count: "n" }],
        brands: countBy("brand"),
        bodyTypes: countBy("bodyType"),
      },
    },
  ];
}

export function toInventoryFacets(result: FacetsAggregate | undefined): InventoryFacets {
  const toFacet = (rows: FacetRow[] = []) => rows.map((r) => ({ value: r._id, count: r.count }));
  return {
    total: result?.total[0]?.n ?? 0,
    brands: toFacet(result?.brands),
    bodyTypes: toFacet(result?.bodyTypes),
  };
}

export async function getInventoryFacets(showSoldListings: boolean): Promise<InventoryFacets> {
  "use cache";
  cacheTag(CARS_TAG);

  return readOrFallback({ total: 0, brands: [], bodyTypes: [] }, async () => {
    const [result] = await Car.aggregate<FacetsAggregate>(
      inventoryFacetsPipeline(showSoldListings),
    );
    return toInventoryFacets(result);
  });
}
