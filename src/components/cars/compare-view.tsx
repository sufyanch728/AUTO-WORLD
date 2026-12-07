import Link from "next/link";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { COMPARE_MAX } from "@/config/constants";
import { carHref, INVENTORY_PATH } from "@/config/inventory";
import { LIST_URL_LIMITS, parseListParam, parseRemovedParam } from "@/config/lists";
import { formatMileage, formatNumber, formatPrice } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { getPublicCarsBySlugs, type PublicCarDetail } from "@/services/car-detail";
import type { SiteSettings } from "@/validations/site-settings";
import { CarImage } from "./car-image";
import { EmptyListGate, ListSync, RemoveFromListButton } from "./list-sync";
import { RemovedNotice } from "./removed-notice";
import { StatusBadge } from "./status-badge";

/** "Not provided" rather than a guessed value (FR-COMP-004). */
const NOT_PROVIDED = "Not provided";

type Row = { label: string; value: (car: PublicCarDetail) => React.ReactNode };

/** The aligned specifications of FR-COMP-003. */
export function compareRows(regional: SiteSettings["regional"]): Row[] {
  const text = (v: string | number | undefined) =>
    v === undefined || v === "" ? NOT_PROVIDED : String(v);
  return [
    {
      label: "Price",
      value: (c) => (c.price !== undefined ? formatPrice(c.price, regional) : NOT_PROVIDED),
    },
    { label: "Year", value: (c) => text(c.year) },
    { label: "Condition", value: (c) => text(c.condition) },
    {
      label: "Mileage",
      value: (c) =>
        c.mileage !== undefined
          ? formatMileage(c.mileage, regional.mileageUnit, regional.locale)
          : NOT_PROVIDED,
    },
    { label: "Fuel type", value: (c) => text(c.fuelType) },
    { label: "Transmission", value: (c) => text(c.transmission) },
    {
      label: "Engine capacity",
      value: (c) =>
        c.fuelType === "Electric"
          ? "Not applicable"
          : c.engineCapacityCc !== undefined
            ? `${formatNumber(c.engineCapacityCc, regional.locale)} cc`
            : NOT_PROVIDED,
    },
    { label: "Body type", value: (c) => text(c.bodyType) },
    { label: "Status", value: (c) => <StatusBadge status={c.status} /> },
  ];
}

export async function CompareView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested = parseListParam(params.cars, LIST_URL_LIMITS.compare);
  const removed = parseRemovedParam(params.removed);
  const settings = await getSiteSettings();
  const cars = await getPublicCarsBySlugs(requested, settings.inventory.showSoldListings);
  const rows = compareRows(settings.regional);

  return (
    <div className="space-y-6">
      <ListSync list="compare" requested={requested} found={cars.map((c) => c.slug)} />
      {removed > 0 && <RemovedNotice count={removed} list="comparison" />}

      {cars.length === 0 ? (
        <EmptyListGate list="compare" requested={requested} fallback={<CompareSkeleton />}>
          <EmptyState
            title="No cars to compare yet"
            description={`Add up to ${COMPARE_MAX} cars from the inventory with the compare button, then come back here to see them side by side.`}
            action={<ButtonLink href={INVENTORY_PATH}>Browse cars</ButtonLink>}
          />
        </EmptyListGate>
      ) : (
        <>
          <div className="border-line rounded-card overflow-x-auto border">
            <table className="w-full min-w-[40rem] table-fixed border-collapse text-sm">
              <caption className="sr-only">Comparison of {cars.length} cars</caption>
              <colgroup>
                <col className="w-36 sm:w-44" />
                {cars.map((c) => (
                  <col key={c.id} />
                ))}
              </colgroup>
              <thead>
                <tr className="align-top">
                  <td className="bg-ink-900 p-4" />
                  {cars.map((car) => (
                    <th
                      key={car.id}
                      scope="col"
                      className="bg-ink-900 border-line border-l p-4 text-left font-normal"
                    >
                      <Link href={carHref(car.slug)} className="group block">
                        <CarImage
                          src={car.images[0]?.url}
                          alt={car.images[0]?.alt ?? car.title}
                          sizes="(min-width: 1024px) 320px, 45vw"
                          className="rounded-xl"
                        />
                        <span className="group-hover:text-electric-300 mt-3 block text-base font-semibold text-balance">
                          {car.title}
                        </span>
                      </Link>
                      <RemoveFromListButton
                        list="compare"
                        car={car}
                        className="text-text-subtle hover:text-danger mt-2 text-sm underline-offset-4 hover:underline"
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className="border-line border-t">
                    <th scope="row" className="text-text-subtle p-4 text-left font-medium">
                      {row.label}
                    </th>
                    {cars.map((car) => {
                      const value = row.value(car);
                      return (
                        <td
                          key={car.id}
                          className={`border-line border-l p-4 tabular-nums ${value === NOT_PROVIDED ? "text-text-subtle italic" : "font-medium"}`}
                        >
                          {value}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-text-subtle text-sm">
              Your comparison is saved in this browser. Share this page&apos;s link to show it to
              someone else.
            </p>
            {cars.length < COMPARE_MAX && (
              <Link href={INVENTORY_PATH} className={buttonClasses("secondary", "sm")}>
                Add another car
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function CompareSkeleton() {
  return (
    <div className="border-line rounded-card space-y-4 border p-4" aria-hidden>
      <div className="grid grid-cols-3 gap-4">
        <Skeleton className="aspect-4/3" />
        <Skeleton className="aspect-4/3" />
        <Skeleton className="aspect-4/3" />
      </div>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-8" />
      ))}
    </div>
  );
}
