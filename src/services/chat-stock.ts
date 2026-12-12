import "server-only";
import { cacheTag } from "next/cache";
import { publicStatuses } from "@/config/constants";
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
import { buildInventoryMatch } from "./inventory";

/**
 * Stock reads used only by the chat assistant: a whole-stock overview (so it can say
 * what colours, brands and price range we carry) and a search that can also filter by
 * exterior colour, which the public inventory filters do not offer.
 */

export type FacetCount = { value: string; count: number };
export type CheapCar = {
  title: string;
  slug: string;
  price?: number;
  year?: number;
  colour?: string;
};

export type StockOverview = {
  total: number;
  byStatus: FacetCount[];
  priceMin?: number;
  priceMax?: number;
  yearMin?: number;
  yearMax?: number;
  brands: FacetCount[];
  bodyTypes: FacetCount[];
  fuelTypes: FacetCount[];
  transmissions: FacetCount[];
  colours: FacetCount[];
  cheapest: CheapCar[];
};

const EMPTY_OVERVIEW: StockOverview = {
  total: 0,
  byStatus: [],
  brands: [],
  bodyTypes: [],
  fuelTypes: [],
  transmissions: [],
  colours: [],
  cheapest: [],
};

const facet = (field: string) => [
  { $match: { [field]: { $nin: [null, ""] } } },
  { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  { $sort: { count: -1 as const, _id: 1 as const } },
  { $project: { _id: 0, value: "$_id", count: 1 } },
];

export async function getStockOverview(showSoldListings: boolean): Promise<StockOverview> {
  "use cache";
  cacheTag(CARS_TAG);

  return readOrFallback(EMPTY_OVERVIEW, async () => {
    const [r] = await Car.aggregate([
      { $match: { status: { $in: publicStatuses(showSoldListings) } } },
      {
        $facet: {
          total: [{ $count: "n" }],
          byStatus: facet("status"),
          brands: facet("brand"),
          bodyTypes: facet("bodyType"),
          fuelTypes: facet("fuelType"),
          transmissions: facet("transmission"),
          colours: facet("exteriorColour"),
          ranges: [
            { $match: { status: { $ne: "Sold" } } },
            {
              $group: {
                _id: null,
                priceMin: { $min: "$price" },
                priceMax: { $max: "$price" },
                yearMin: { $min: "$year" },
                yearMax: { $max: "$year" },
              },
            },
          ],
          cheapest: [
            { $match: { status: "Available", price: { $gt: 0 } } },
            { $sort: { price: 1, _id: 1 } },
            { $limit: 4 },
            {
              $project: { _id: 0, title: 1, slug: 1, price: 1, year: 1, colour: "$exteriorColour" },
            },
          ],
        },
      },
    ]);
    const ranges = r?.ranges?.[0] ?? {};
    return {
      total: r?.total?.[0]?.n ?? 0,
      byStatus: r?.byStatus ?? [],
      priceMin: ranges.priceMin ?? undefined,
      priceMax: ranges.priceMax ?? undefined,
      yearMin: ranges.yearMin ?? undefined,
      yearMax: ranges.yearMax ?? undefined,
      brands: r?.brands ?? [],
      bodyTypes: r?.bodyTypes ?? [],
      fuelTypes: r?.fuelTypes ?? [],
      transmissions: r?.transmissions ?? [],
      colours: r?.colours ?? [],
      cheapest: r?.cheapest ?? [],
    };
  });
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type ColourSearchResult = {
  cars: Array<PublicCarSummary & { colour?: string }>;
  total: number;
};

/** The inventory search plus an exterior-colour filter ("black" matches "Crystal Black"). */
export async function searchStockByColour(
  query: InventoryQuery,
  colour: string,
  showSoldListings: boolean,
): Promise<ColourSearchResult> {
  "use cache";
  cacheTag(CARS_TAG);

  return readOrFallback<ColourSearchResult>({ cars: [], total: 0 }, async () => {
    const match = {
      ...buildInventoryMatch(query, showSoldListings),
      exteriorColour: { $regex: escapeRegex(colour.trim()), $options: "i" },
    };
    const sort: Record<InventoryQuery["sort"], Record<string, 1 | -1>> = {
      newest: { publishedAt: -1, _id: -1 },
      price_asc: { price: 1, _id: 1 },
      price_desc: { price: -1, _id: -1 },
    };
    const [r] = await Car.aggregate<{
      results: Array<SummarySource & { exteriorColour?: string }>;
      total: Array<{ n: number }>;
    }>([
      { $match: match },
      {
        $facet: {
          results: [
            { $sort: sort[query.sort] },
            { $limit: query.pageSize },
            { $project: { ...SUMMARY_FIELDS, exteriorColour: 1 } },
          ],
          total: [{ $count: "n" }],
        },
      },
    ]);
    return {
      total: r?.total[0]?.n ?? 0,
      cars: (r?.results ?? []).map((doc) => ({
        ...toPublicSummary(doc),
        colour: doc.exteriorColour ?? undefined,
      })),
    };
  });
}
