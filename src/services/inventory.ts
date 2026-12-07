import "server-only";
import { cacheTag } from "next/cache";
import type { PipelineStage } from "mongoose";
import { publicStatuses, type CarStatus } from "@/config/constants";
import { Car } from "@/models";
import type { InventoryQuery } from "@/validations/inventory";
import {
  CARS_TAG,
  readOrFallback,
  SUMMARY_FIELDS,
  toPublicSummary,
  type PublicCarSummary,
  type SummarySource,
} from "./cars";

/**
 * Public inventory search (FR-CAT-001 to 012, NFR-PERF-003). Takes an already-validated
 * InventoryQuery: no raw request value reaches the database (SRS 11.2).
 */

export type InventoryPage = {
  cars: PublicCarSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/** Turns a keyword into an AND search: every word must match (title, brand or model). */
export function textSearchExpression(q: string): string {
  return q
    .replace(/["\\-]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((term) => `"${term}"`)
    .join(" ");
}

/** The statuses a search may return: the requested ones that are public, else all public. */
export function allowedStatuses(query: InventoryQuery, showSoldListings: boolean): CarStatus[] {
  const visible = publicStatuses(showSoldListings);
  const requested = query.statuses.filter((s) => visible.includes(s));
  return requested.length > 0 ? requested : visible;
}

export function buildInventoryMatch(
  query: InventoryQuery,
  showSoldListings: boolean,
): Record<string, unknown> {
  const match: Record<string, unknown> = {
    status: { $in: allowedStatuses(query, showSoldListings) },
  };
  const search = query.q ? textSearchExpression(query.q) : "";
  if (search) match.$text = { $search: search, $caseSensitive: false };
  if (query.brands.length) match.brand = { $in: query.brands };
  if (query.bodyTypes.length) match.bodyType = { $in: query.bodyTypes };
  if (query.fuelTypes.length) match.fuelType = { $in: query.fuelTypes };
  if (query.transmissions.length) match.transmission = { $in: query.transmissions };
  if (query.conditions.length) match.condition = { $in: query.conditions };

  const range = (min?: number, max?: number) => {
    const r: Record<string, number> = {};
    if (min !== undefined) r.$gte = min;
    if (max !== undefined) r.$lte = max;
    return Object.keys(r).length ? r : undefined;
  };
  const price = range(query.minPrice, query.maxPrice);
  if (price) match.price = price;
  const year = range(query.minYear, query.maxYear);
  if (year) match.year = year;
  // New cars may have no mileage; treat them as 0 km.
  if (query.maxMileage !== undefined) {
    match.$or = [{ mileage: { $lte: query.maxMileage } }, { mileage: null }];
  }
  return match;
}

/** Sold listings always come after Available and Reserved ones (FR-CAT-012). */
export function inventoryPipeline(
  query: InventoryQuery,
  showSoldListings: boolean,
): PipelineStage[] {
  const sortBy: Record<InventoryQuery["sort"], Record<string, 1 | -1>> = {
    newest: { _soldLast: 1, publishedAt: -1, _id: -1 },
    price_asc: { _soldLast: 1, price: 1, _id: 1 },
    price_desc: { _soldLast: 1, price: -1, _id: -1 },
  };
  return [
    { $match: buildInventoryMatch(query, showSoldListings) },
    { $addFields: { _soldLast: { $cond: [{ $eq: ["$status", "Sold"] }, 1, 0] } } },
    {
      $facet: {
        results: [
          { $sort: sortBy[query.sort] },
          { $skip: (query.page - 1) * query.pageSize },
          { $limit: query.pageSize },
          { $project: SUMMARY_FIELDS },
        ],
        total: [{ $count: "n" }],
      },
    },
  ];
}

export async function searchInventory(
  query: InventoryQuery,
  showSoldListings: boolean,
): Promise<InventoryPage> {
  "use cache";
  cacheTag(CARS_TAG);

  const empty = { cars: [], total: 0, page: query.page, pageSize: query.pageSize, totalPages: 0 };
  return readOrFallback<InventoryPage>(empty, async () => {
    const [result] = await Car.aggregate<{ results: SummarySource[]; total: Array<{ n: number }> }>(
      inventoryPipeline(query, showSoldListings),
    );
    const total = result?.total[0]?.n ?? 0;
    return {
      cars: (result?.results ?? []).map(toPublicSummary),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  });
}
