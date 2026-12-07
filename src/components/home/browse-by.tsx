import Link from "next/link";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { inventoryHref } from "@/config/inventory";
import type { InventoryFacets } from "@/services/cars";

/**
 * Brands and body types present in public-eligible inventory, each linking to the
 * filtered inventory (FR-HOME-006). Hidden when the inventory is empty.
 */
export function BrowseBy({ facets }: { facets: InventoryFacets }) {
  if (facets.brands.length === 0 && facets.bodyTypes.length === 0) return null;

  return (
    <section
      aria-labelledby="browse-title"
      className="border-line bg-ink-900/50 border-y py-16 sm:py-20"
    >
      <Container>
        <SectionHeading id="browse-title" eyebrow="Explore" title="Find your next car" />
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          {facets.brands.length > 0 && (
            <FacetGroup
              title="By brand"
              items={facets.brands.map((f) => ({
                ...f,
                href: inventoryHref({ brand: f.value }),
              }))}
            />
          )}
          {facets.bodyTypes.length > 0 && (
            <FacetGroup
              title="By body type"
              items={facets.bodyTypes.map((f) => ({
                ...f,
                href: inventoryHref({ bodyType: f.value }),
              }))}
            />
          )}
        </div>
      </Container>
    </section>
  );
}

function FacetGroup({
  title,
  items,
}: {
  title: string;
  items: Array<{ value: string; count: number; href: string }>;
}) {
  return (
    <div>
      <h3 className="text-text-subtle text-xs font-semibold tracking-[0.2em] uppercase">{title}</h3>
      <ul className="mt-4 flex flex-wrap gap-2.5">
        {items.map((item) => (
          <li key={item.value}>
            <Link
              href={item.href}
              className="border-navy-700 bg-navy-850/60 text-text hover:border-electric-500/60 hover:bg-navy-800 inline-flex h-11 items-center gap-2.5 rounded-full border pr-2 pl-4 text-sm font-medium transition-colors"
            >
              {item.value}
              <span className="bg-ink-950 text-text-muted grid h-7 min-w-7 place-items-center rounded-full px-2 text-xs tabular-nums">
                <span className="sr-only">(</span>
                {item.count}
                <span className="sr-only"> {item.count === 1 ? "car" : "cars"})</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
