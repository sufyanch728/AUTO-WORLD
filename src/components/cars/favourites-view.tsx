import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { INVENTORY_PATH } from "@/config/inventory";
import { LIST_URL_LIMITS, parseListParam, parseRemovedParam } from "@/config/lists";
import { getSiteSettings } from "@/lib/site-settings";
import { getPublicCarsBySlugs } from "@/services/car-detail";
import { CarCard } from "./car-card";
import { EmptyListGate, ListSync } from "./list-sync";
import { RemovedNotice } from "./removed-notice";

/** Saved vehicles (FR-FAV-002); the slugs arrive from this browser's storage via the URL. */
export async function FavouritesView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested = parseListParam(params.cars, LIST_URL_LIMITS.favourites);
  const removed = parseRemovedParam(params.removed);
  const settings = await getSiteSettings();
  const cars = await getPublicCarsBySlugs(requested, settings.inventory.showSoldListings);

  return (
    <div className="space-y-6">
      <ListSync list="favourites" requested={requested} found={cars.map((c) => c.slug)} />
      {removed > 0 && <RemovedNotice count={removed} list="favourites" />}
      {cars.length === 0 ? (
        <EmptyListGate list="favourites" requested={requested} fallback={<FavouritesSkeleton />}>
          <EmptyState
            title="No favourites yet"
            description="Tap the heart on any car to save it here for later."
            action={<ButtonLink href={INVENTORY_PATH}>Browse cars</ButtonLink>}
          />
        </EmptyListGate>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {cars.map((car, i) => (
            <li key={car.id} className="grid">
              <CarCard
                car={{ ...car, image: car.images[0] ?? null }}
                regional={settings.regional}
                eager={i < 3}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FavouritesSkeleton() {
  return (
    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-hidden>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="rounded-card aspect-4/5" />
      ))}
    </div>
  );
}
