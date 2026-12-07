import { CarCard } from "@/components/cars/car-card";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { INVENTORY_PATH } from "@/config/inventory";
import type { PublicCarSummary } from "@/services/cars";
import type { SiteSettings } from "@/validations/site-settings";

/** Featured vehicles (FR-HOME-004). Hidden when no listing qualifies. */
export function FeaturedCars({
  cars,
  regional,
}: {
  cars: PublicCarSummary[];
  regional: SiteSettings["regional"];
}) {
  if (cars.length === 0) return null;

  return (
    <section aria-labelledby="featured-title" className="py-16 sm:py-24">
      <Container>
        <SectionHeading
          id="featured-title"
          eyebrow="Featured"
          title="Hand-picked for you"
          description="A selection of standout vehicles from our current stock."
          action={
            <ButtonLink href={INVENTORY_PATH} variant="secondary" size="sm">
              View all cars
            </ButtonLink>
          }
        />
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {cars.map((car) => (
            <li key={car.id} className="grid">
              <CarCard car={car} regional={regional} />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
