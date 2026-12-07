/**
 * Inventory URL contract (FR-CAT-011): the query parameter names used by /cars.
 * Multi-value filters repeat the parameter, e.g. ?fuel=Petrol&fuel=Hybrid.
 * validations/inventory.ts parses exactly these names.
 */
export const INVENTORY_PATH = "/cars";

export const INVENTORY_PARAMS = {
  query: "q",
  brand: "brand",
  bodyType: "body",
  fuelType: "fuel",
  transmission: "transmission",
  condition: "condition",
  minPrice: "minPrice",
  maxPrice: "maxPrice",
  minYear: "minYear",
  maxYear: "maxYear",
  maxMileage: "maxMileage",
  status: "status",
  sort: "sort",
  page: "page",
  pageSize: "perPage",
} as const;

export type InventoryParamKey = keyof typeof INVENTORY_PARAMS;

/** FR-CAT-006: newest is the default. */
export const INVENTORY_SORTS = {
  newest: "Newest first",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
} as const;
export type InventorySort = keyof typeof INVENTORY_SORTS;
export const DEFAULT_SORT: InventorySort = "newest";

/** Statuses a visitor can filter by; Sold only when showSoldListings is on (FR-CAT-012). */
export const PUBLIC_STATUS_FILTERS = ["Available", "Reserved", "Sold"] as const;
export type PublicStatusFilter = (typeof PUBLIC_STATUS_FILTERS)[number];

export const MILEAGE_STEPS = [10_000, 25_000, 50_000, 75_000, 100_000, 150_000] as const;

export type InventoryFilters = Partial<
  Record<InventoryParamKey, string | number | readonly (string | number)[]>
>;

/** Builds a /cars link with only the values that are set, in a stable order. */
export function inventoryHref(filters: InventoryFilters = {}): string {
  const params = new URLSearchParams();
  for (const [key, name] of Object.entries(INVENTORY_PARAMS) as Array<
    [InventoryParamKey, string]
  >) {
    const value = filters[key];
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) {
      if (v !== undefined && v !== null && v !== "") params.append(name, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${INVENTORY_PATH}?${qs}` : INVENTORY_PATH;
}

export function carHref(slug: string): string {
  return `${INVENTORY_PATH}/${encodeURIComponent(slug)}`;
}
