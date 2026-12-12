import { TrackEvent } from "@/components/analytics/track";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CAR_LIMITS } from "@/validations/car";
import { INVENTORY_SORTS, type InventorySort } from "@/config/inventory";
import { currentYear } from "@/lib/clock";
import { formatNumber } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { getInventoryFacets } from "@/services/cars";
import { searchInventory } from "@/services/inventory";
import {
  activeFilterCount,
  clearFiltersHref,
  parseInventoryQuery,
  queryHref,
  toInventoryFilters,
} from "@/validations/inventory";
import { ActiveFilters } from "./active-filters";
import { CARD_SIZES, CarCard } from "./car-card";
import { FilterPanel } from "./filter-panel";
import { InventoryTransition, PendingResults } from "./inventory-transition";
import { Pagination } from "./pagination";
import { SortSelect } from "./sort-select";

/**
 * Inventory search results with filters (UC-01, FR-CAT-001 to 012). Reads the URL, so it
 * renders inside <Suspense>; the rest of the page stays in the static shell.
 */
export async function InventoryView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const latestYear = (await currentYear()) + 1; // next year's models are listed (SRS 8.3.1)
  const query = parseInventoryQuery(await searchParams, { latestYear });
  const settings = await getSiteSettings();
  const { showSoldListings } = settings.inventory;
  const [result, facets] = await Promise.all([
    searchInventory(query, showSoldListings),
    getInventoryFacets(showSoldListings),
  ]);

  const activeCount = activeFilterCount(query);
  const clearHref = clearFiltersHref(query);
  const sortHrefs = Object.fromEntries(
    (Object.keys(INVENTORY_SORTS) as InventorySort[]).map((s) => [
      s,
      queryHref(query, { sort: s, page: 1 }),
    ]),
  ) as Record<InventorySort, string>;
  const from = (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.page * result.pageSize, result.total);
  const { locale } = settings.regional;

  // SRS 7.5: which filters were used (names only, never values) and how many results.
  const filtersUsed = Object.entries(toInventoryFilters(query))
    .filter(
      ([key, v]) =>
        !["sort", "page", "pageSize"].includes(key) &&
        v !== undefined &&
        (!Array.isArray(v) || v.length > 0),
    )
    .map(([key]) => key);

  return (
    <InventoryTransition>
      <TrackEvent
        name="search_inventory"
        properties={{ filters: filtersUsed, resultCount: result.total }}
      />
      <div className="grid gap-8 lg:grid-cols-[17rem_1fr] xl:gap-12">
        <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-2">
          <FilterPanel
            query={query}
            brands={facets.brands}
            bodyTypes={facets.bodyTypes}
            showStatus={showSoldListings}
            mileageUnit={settings.regional.mileageUnit}
            currency={settings.regional.currency}
            yearRange={{
              min: Math.max(CAR_LIMITS.minYear, latestYear - 35),
              max: latestYear,
            }}
            activeCount={activeCount}
            clearHref={clearHref}
          />
        </aside>

        <section aria-labelledby="results-heading" className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Result count updates with every search (UC-01 step 5). */}
            <h2 id="results-heading" aria-live="polite" className="text-text-muted text-sm">
              {result.total === 0 ? (
                "No cars found"
              ) : result.cars.length === 0 ? (
                `${formatNumber(result.total, locale)} cars`
              ) : (
                <>
                  Showing{" "}
                  <strong className="text-text tabular-nums">
                    {formatNumber(from, locale)}–{formatNumber(to, locale)}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-text tabular-nums">
                    {formatNumber(result.total, locale)}
                  </strong>{" "}
                  {result.total === 1 ? "car" : "cars"}
                </>
              )}
            </h2>
            <SortSelect value={query.sort} hrefs={sortHrefs} />
          </div>

          <ActiveFilters query={query} regional={settings.regional} />

          <PendingResults>
            {result.cars.length > 0 ? (
              <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {result.cars.map((car, i) => (
                  <li key={car.id} className="grid">
                    {/* The first row is above the fold on most screens. */}
                    <CarCard
                      car={car}
                      regional={settings.regional}
                      eager={i < 3}
                      highPriority={i === 0}
                      sizes={CARD_SIZES.besideSidebar}
                    />
                  </li>
                ))}
              </ul>
            ) : result.total > 0 ? (
              <EmptyState
                title="That page doesn't exist"
                description="There are fewer results than that. Go back to the first page."
                action={<ButtonLink href={queryHref(query, { page: 1 })}>First page</ButtonLink>}
              />
            ) : activeCount > 0 ? (
              <EmptyState
                title="No cars match your search"
                description="Try removing a filter or searching for something broader."
                action={<ButtonLink href={clearHref}>Clear all filters</ButtonLink>}
              />
            ) : (
              <EmptyState
                title="No cars in stock right now"
                description="New arrivals are added regularly. Get in touch and we'll let you know."
                action={<ButtonLink href="/contact">Contact us</ButtonLink>}
              />
            )}
          </PendingResults>

          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            hrefFor={(p) => queryHref(query, { page: p })}
          />
        </section>
      </div>
    </InventoryTransition>
  );
}
