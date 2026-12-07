import {
  BODY_TYPES,
  CONDITIONS,
  FUEL_TYPES,
  PAGINATION,
  TRANSMISSIONS,
  type CarStatus,
} from "@/config/constants";
import {
  DEFAULT_SORT,
  INVENTORY_PARAMS,
  INVENTORY_SORTS,
  PUBLIC_STATUS_FILTERS,
  inventoryHref,
  type InventoryFilters,
  type InventorySort,
} from "@/config/inventory";
import { CAR_LIMITS, maxModelYear } from "./car";

/**
 * Inventory query parsing (FR-CAT-003 to 012). Every value is checked against an
 * allow-list or numeric bounds; anything invalid is ignored rather than failing the page
 * (FR-CAT-010), and only these typed values ever reach a database query (SRS 11.2).
 */

type RawParams = Record<string, string | string[] | undefined>;

export { MILEAGE_STEPS, PUBLIC_STATUS_FILTERS } from "@/config/inventory";
type PublicStatusFilter = (typeof PUBLIC_STATUS_FILTERS)[number] & CarStatus;

export const QUERY_LIMITS = {
  keywordLength: 100,
  keywordTerms: 8,
  multiValues: 20,
  maxPage: 1000,
  maxPrice: 10_000_000_000,
  maxMileage: 2_000_000,
} as const;

export type InventoryQuery = {
  q?: string;
  brands: string[];
  bodyTypes: (typeof BODY_TYPES)[number][];
  fuelTypes: (typeof FUEL_TYPES)[number][];
  transmissions: (typeof TRANSMISSIONS)[number][];
  conditions: (typeof CONDITIONS)[number][];
  statuses: PublicStatusFilter[];
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  maxYear?: number;
  maxMileage?: number;
  sort: InventorySort;
  page: number;
  pageSize: number;
};

function all(raw: RawParams, name: string): string[] {
  const v = raw[name];
  return (Array.isArray(v) ? v : v === undefined ? [] : [v]).map((s) => s.trim()).filter(Boolean);
}

function first(raw: RawParams, name: string): string | undefined {
  return all(raw, name)[0];
}

/** Matches enum values case-insensitively ("suv" -> "SUV") and drops unknown ones. */
function pickEnum<T extends string>(values: string[], allowed: readonly T[]): T[] {
  const byLower = new Map(allowed.map((a) => [a.toLowerCase(), a]));
  const picked = values
    .map((v) => byLower.get(v.toLowerCase()))
    .filter((v): v is T => v !== undefined);
  return [...new Set(picked)].slice(0, QUERY_LIMITS.multiValues);
}

function int(value: string | undefined, min: number, max: number): number | undefined {
  if (value === undefined || !/^\d{1,13}$/.test(value)) return undefined;
  const n = Number(value);
  return n >= min && n <= max ? n : undefined;
}

/** Puts a reversed min/max pair back in order. */
function ordered(min?: number, max?: number): [number | undefined, number | undefined] {
  return min !== undefined && max !== undefined && min > max ? [max, min] : [min, max];
}

/**
 * `latestYear` caps the year filters; render code passes it in because Cache Components
 * routes may not read the clock while rendering (see lib/clock.ts).
 */
export function parseInventoryQuery(
  raw: RawParams,
  { latestYear = maxModelYear() }: { latestYear?: number } = {},
): InventoryQuery {
  const P = INVENTORY_PARAMS;

  const q = first(raw, P.query)?.replace(/\s+/g, " ").slice(0, QUERY_LIMITS.keywordLength).trim();

  const brands = [
    ...new Map(
      all(raw, P.brand)
        .filter((b) => b.length <= 60)
        .map((b) => [b.toLowerCase(), b]),
    ).values(),
  ].slice(0, QUERY_LIMITS.multiValues);

  const [minPrice, maxPrice] = ordered(
    int(first(raw, P.minPrice), 0, QUERY_LIMITS.maxPrice),
    int(first(raw, P.maxPrice), 0, QUERY_LIMITS.maxPrice),
  );
  const [minYear, maxYear] = ordered(
    int(first(raw, P.minYear), CAR_LIMITS.minYear, latestYear),
    int(first(raw, P.maxYear), CAR_LIMITS.minYear, latestYear),
  );

  const sort = first(raw, P.sort);
  const pageSize = int(first(raw, P.pageSize), 1, PAGINATION.maxPageSize);

  return {
    q: q || undefined,
    brands,
    bodyTypes: pickEnum(all(raw, P.bodyType), BODY_TYPES),
    fuelTypes: pickEnum(all(raw, P.fuelType), FUEL_TYPES),
    transmissions: pickEnum(all(raw, P.transmission), TRANSMISSIONS),
    conditions: pickEnum(all(raw, P.condition), CONDITIONS),
    statuses: pickEnum(all(raw, P.status), PUBLIC_STATUS_FILTERS),
    minPrice,
    maxPrice,
    minYear,
    maxYear,
    maxMileage: int(first(raw, P.maxMileage), 0, QUERY_LIMITS.maxMileage),
    sort: sort && sort in INVENTORY_SORTS ? (sort as InventorySort) : DEFAULT_SORT,
    page: int(first(raw, P.page), 1, QUERY_LIMITS.maxPage) ?? 1,
    pageSize: pageSize ?? PAGINATION.defaultPageSize,
  };
}

/** Same as parseInventoryQuery, for URLSearchParams (Route Handlers). */
export function parseInventorySearchParams(params: URLSearchParams): InventoryQuery {
  const raw: RawParams = {};
  for (const key of new Set(params.keys())) raw[key] = params.getAll(key);
  return parseInventoryQuery(raw);
}

/** The filters that narrow results (sort, page and page size are not filters). */
export function activeFilterCount(q: InventoryQuery): number {
  return (
    (q.q ? 1 : 0) +
    q.brands.length +
    q.bodyTypes.length +
    q.fuelTypes.length +
    q.transmissions.length +
    q.conditions.length +
    q.statuses.length +
    (q.minPrice !== undefined ? 1 : 0) +
    (q.maxPrice !== undefined ? 1 : 0) +
    (q.minYear !== undefined ? 1 : 0) +
    (q.maxYear !== undefined ? 1 : 0) +
    (q.maxMileage !== undefined ? 1 : 0)
  );
}

/** Canonical URL values for a query; defaults are left out to keep links short. */
export function toInventoryFilters(q: InventoryQuery): InventoryFilters {
  return {
    query: q.q,
    brand: q.brands,
    bodyType: q.bodyTypes,
    fuelType: q.fuelTypes,
    transmission: q.transmissions,
    condition: q.conditions,
    status: q.statuses,
    minPrice: q.minPrice,
    maxPrice: q.maxPrice,
    minYear: q.minYear,
    maxYear: q.maxYear,
    maxMileage: q.maxMileage,
    sort: q.sort === DEFAULT_SORT ? undefined : q.sort,
    page: q.page === 1 ? undefined : q.page,
    pageSize: q.pageSize === PAGINATION.defaultPageSize ? undefined : q.pageSize,
  };
}

export function queryHref(q: InventoryQuery, changes: Partial<InventoryQuery> = {}): string {
  return inventoryHref(toInventoryFilters({ ...q, ...changes }));
}

/** Clears every filter but keeps sort and page size (FR-CAT-007). */
export function clearFiltersHref(q: InventoryQuery): string {
  return queryHref({
    ...parseInventoryQuery({}, { latestYear: CAR_LIMITS.minYear }),
    sort: q.sort,
    pageSize: q.pageSize,
  });
}
