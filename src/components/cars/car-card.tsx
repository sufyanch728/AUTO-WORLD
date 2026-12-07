import Link from "next/link";
import { carHref } from "@/config/inventory";
import { formatMileage, formatPrice } from "@/lib/format";
import type { PublicCarSummary } from "@/services/cars";
import type { SiteSettings } from "@/validations/site-settings";
import { CarImage } from "./car-image";
import { CardListActions } from "./list-toggles";
import { StatusBadge } from "./status-badge";

/**
 * Vehicle card (FR-CAT-002): primary image, title, year, price and status badge, plus
 * mileage, fuel type and transmission when present. The whole card is one link; the
 * favourite and compare toggles sit above it.
 */
export function CarCard({
  car,
  regional,
  eager = false,
}: {
  car: PublicCarSummary;
  regional: SiteSettings["regional"];
  eager?: boolean;
}) {
  const specs = [
    car.mileage !== undefined
      ? formatMileage(car.mileage, regional.mileageUnit, regional.locale)
      : null,
    car.fuelType,
    car.transmission,
  ].filter((s): s is string => Boolean(s));

  return (
    <article className="group border-line bg-ink-900 rounded-card hover:border-electric-500/50 hover:shadow-glow focus-within:border-electric-500/60 relative flex flex-col overflow-hidden border transition duration-300">
      <div className="relative">
        <CarImage
          src={car.image?.url}
          alt={car.image?.alt ?? car.title}
          sizes="(min-width: 1280px) 400px, (min-width: 768px) 50vw, 100vw"
          eager={eager}
          className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
        />
        <StatusBadge
          status={car.status}
          className="bg-ink-950/80 absolute top-3 left-3 backdrop-blur"
        />
        <CardListActions car={{ id: car.id, slug: car.slug, title: car.title }} />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-text-subtle text-sm tabular-nums">
          {[car.year, car.condition].filter(Boolean).join(" · ")}
        </p>
        <h3 className="mt-1 text-lg leading-snug font-semibold text-balance">
          <Link
            href={carHref(car.slug)}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {car.title}
          </Link>
        </h3>

        {specs.length > 0 && (
          <ul className="text-text-muted mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {specs.map((spec, i) => (
              <li key={spec} className="flex items-center gap-3">
                {i > 0 && <span aria-hidden className="bg-navy-700 size-1 rounded-full" />}
                {spec}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-auto pt-5 text-xl font-bold tabular-nums">
          {car.price !== undefined ? (
            formatPrice(car.price, regional)
          ) : (
            <span className="text-text-muted text-base font-medium">Price on request</span>
          )}
        </p>
      </div>
    </article>
  );
}
