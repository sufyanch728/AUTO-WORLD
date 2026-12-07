/**
 * Inventory URL contract (FR-CAT-011): the query parameter names used by links into
 * /cars. The Phase 5 inventory page parses these same names, so keep both in step.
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
} as const;

export type InventoryFilters = Partial<Record<keyof typeof INVENTORY_PARAMS, string | number>>;

/** Builds a /cars link with only the filters that are set, in a stable order. */
export function inventoryHref(filters: InventoryFilters = {}): string {
  const params = new URLSearchParams();
  for (const [key, name] of Object.entries(INVENTORY_PARAMS) as Array<
    [keyof typeof INVENTORY_PARAMS, string]
  >) {
    const value = filters[key];
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  const qs = params.toString();
  return qs ? `${INVENTORY_PATH}?${qs}` : INVENTORY_PATH;
}

export function carHref(slug: string): string {
  return `${INVENTORY_PATH}/${encodeURIComponent(slug)}`;
}
