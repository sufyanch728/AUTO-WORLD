import "server-only";
import { cacheTag } from "next/cache";
import { Types, type PipelineStage } from "mongoose";
import { publicStatuses, type CarStatus } from "@/config/constants";
import { isValidSlug } from "@/lib/slug";
import { Car, type CarDoc } from "@/models";
import {
  CARS_TAG,
  readOrFallback,
  SUMMARY_FIELDS,
  toPublicSummary,
  type PublicCarImage,
  type PublicCarSummary,
  type SummarySource,
} from "./cars";

/** Vehicle detail reads (FR-DETAIL-001 to 009, BR-019). */

export type PublicCarDetail = PublicCarSummary & {
  engineCapacityCc?: number;
  engine?: string;
  drivetrain?: string;
  exteriorColour?: string;
  seats?: number;
  description?: string;
  features: string[];
  /** Primary image first, then in the administrator's order. */
  images: PublicCarImage[];
  seo: { metaTitle?: string; metaDescription?: string };
  publishedAt?: string;
  updatedAt?: string;
};

export type CarLookup =
  | { kind: "found"; car: PublicCarDetail }
  | { kind: "redirect"; slug: string }
  | { kind: "not-found" };

export const DETAIL_FIELDS = {
  ...SUMMARY_FIELDS,
  engineCapacityCc: 1,
  engine: 1,
  drivetrain: 1,
  exteriorColour: 1,
  seats: 1,
  description: 1,
  features: 1,
  seo: 1,
  publishedAt: 1,
  updatedAt: 1,
} as const;

export type DetailSource = SummarySource &
  Pick<
    CarDoc,
    | "engineCapacityCc"
    | "engine"
    | "drivetrain"
    | "exteriorColour"
    | "seats"
    | "description"
    | "features"
    | "seo"
    | "publishedAt"
  > & { updatedAt?: Date };

const orUndefined = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

export function toPublicDetail(doc: DetailSource): PublicCarDetail {
  const images = [...(doc.images ?? [])]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.order - b.order)
    .map((i) => ({
      url: i.url,
      alt: i.alt || doc.title,
      width: orUndefined(i.width),
      height: orUndefined(i.height),
    }));
  return {
    ...toPublicSummary(doc),
    engineCapacityCc: doc.fuelType === "Electric" ? undefined : orUndefined(doc.engineCapacityCc),
    engine: orUndefined(doc.engine),
    drivetrain: orUndefined(doc.drivetrain),
    exteriorColour: orUndefined(doc.exteriorColour),
    seats: orUndefined(doc.seats),
    description: orUndefined(doc.description),
    features: [...(doc.features ?? [])],
    images,
    seo: {
      metaTitle: orUndefined(doc.seo?.metaTitle),
      metaDescription: orUndefined(doc.seo?.metaDescription),
    },
    publishedAt: doc.publishedAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
  };
}

/**
 * Finds a public-eligible listing by its current or a previous slug (FR-DETAIL-007, 008).
 * Draft, Archived and (unless shown) Sold listings are not found. A database failure
 * throws so the visitor sees the error page rather than a wrong 404.
 */
export async function getCarBySlug(slug: string, showSoldListings: boolean): Promise<CarLookup> {
  "use cache";
  cacheTag(CARS_TAG);

  if (!isValidSlug(slug)) return { kind: "not-found" };

  return readOrFallback<CarLookup>(
    { kind: "not-found" },
    async () => {
      const doc = await Car.findOne(
        {
          $or: [{ slug }, { previousSlugs: slug }],
          status: { $in: publicStatuses(showSoldListings) },
        },
        DETAIL_FIELDS,
      ).lean<DetailSource>();
      if (!doc) return { kind: "not-found" };
      if (doc.slug !== slug) return { kind: "redirect", slug: doc.slug };
      return { kind: "found", car: toPublicDetail(doc) };
    },
    { rethrow: true },
  );
}

/**
 * Related vehicles (FR-DETAIL-006): up to four Available or Reserved listings (never Sold,
 * never the current one) with the same body type or brand, preferring a price within
 * ±25 %, then the closer match, then the nearer price.
 */
export function relatedCarsPipeline(
  car: Pick<PublicCarSummary, "id" | "brand" | "bodyType" | "price">,
  limit = 4,
): PipelineStage[] | null {
  const similar: Record<string, string>[] = [];
  if (car.bodyType) similar.push({ bodyType: car.bodyType });
  if (car.brand) similar.push({ brand: car.brand });
  if (similar.length === 0 || !Types.ObjectId.isValid(car.id)) return null;

  const price = car.price ?? null;
  const RELATED_STATUSES: CarStatus[] = ["Available", "Reserved"];
  return [
    {
      $match: {
        status: { $in: RELATED_STATUSES },
        $or: similar,
        _id: { $ne: new Types.ObjectId(car.id) },
      },
    },
    {
      $addFields: {
        _priceGap:
          price === null
            ? Number.MAX_SAFE_INTEGER
            : { $abs: { $subtract: [{ $ifNull: ["$price", Number.MAX_SAFE_INTEGER] }, price] } },
        _matches: {
          $add: [
            { $cond: [{ $eq: ["$bodyType", car.bodyType ?? null] }, 1, 0] },
            { $cond: [{ $eq: ["$brand", car.brand ?? null] }, 1, 0] },
          ],
        },
      },
    },
    {
      $addFields: {
        _inBand: price === null ? 0 : { $cond: [{ $lte: ["$_priceGap", price * 0.25] }, 1, 0] },
      },
    },
    { $sort: { _inBand: -1, _matches: -1, _priceGap: 1, publishedAt: -1, _id: 1 } },
    { $limit: limit },
    { $project: SUMMARY_FIELDS },
  ];
}

export async function getRelatedCars(
  car: Pick<PublicCarSummary, "id" | "brand" | "bodyType" | "price">,
): Promise<PublicCarSummary[]> {
  "use cache";
  cacheTag(CARS_TAG);

  const pipeline = relatedCarsPipeline(car);
  if (!pipeline) return [];
  return readOrFallback([], async () =>
    (await Car.aggregate<SummarySource>(pipeline)).map(toPublicSummary),
  );
}

/**
 * Public-eligible listings by slug, in the order asked, for Compare and Favourites
 * (FR-COMP-006, FR-FAV-002). Slugs that are no longer public are simply missing.
 */
export async function getPublicCarsBySlugs(
  slugs: string[],
  showSoldListings: boolean,
): Promise<PublicCarDetail[]> {
  "use cache";
  cacheTag(CARS_TAG);

  const valid = [...new Set(slugs.filter(isValidSlug))].slice(0, 48);
  if (valid.length === 0) return [];
  return readOrFallback([], async () => {
    const docs = await Car.find(
      { slug: { $in: valid }, status: { $in: publicStatuses(showSoldListings) } },
      DETAIL_FIELDS,
    ).lean<DetailSource[]>();
    const bySlug = new Map(docs.map((d) => [d.slug, toPublicDetail(d)]));
    return valid.flatMap((s) => bySlug.get(s) ?? []);
  });
}

export type SitemapCar = { slug: string; updatedAt?: string };

/**
 * Slugs of public-eligible listings: Available and Reserved for the sitemap (FR-SEO-003),
 * plus Sold when shown, for prerendering detail pages.
 */
export async function getPublicCarSlugs(statuses: CarStatus[]): Promise<SitemapCar[]> {
  "use cache";
  cacheTag(CARS_TAG);

  return readOrFallback([], async () => {
    const docs = await Car.find({ status: { $in: statuses } }, { slug: 1, updatedAt: 1 })
      .sort({ publishedAt: -1 })
      .limit(5000)
      .lean<Array<{ slug: string; updatedAt?: Date }>>();
    return docs.map((d) => ({ slug: d.slug, updatedAt: d.updatedAt?.toISOString() }));
  });
}
