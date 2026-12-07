import Link from "next/link";
import { formatMileage, formatPrice } from "@/lib/format";
import type { SiteSettings } from "@/validations/site-settings";
import { clearFiltersHref, queryHref, type InventoryQuery } from "@/validations/inventory";

type Chip = { label: string; href: string };

/** One chip per active filter; each removes itself, plus "Clear all" (FR-CAT-007). */
export function activeFilterChips(q: InventoryQuery, regional: SiteSettings["regional"]): Chip[] {
  const reset = { page: 1 };
  const without = <K extends keyof InventoryQuery>(key: K, value: unknown) => {
    const current = q[key];
    const next = Array.isArray(current) ? current.filter((v) => v !== value) : undefined;
    return queryHref(q, { ...reset, [key]: next });
  };
  const chips: Chip[] = [];
  if (q.q) chips.push({ label: `“${q.q}”`, href: without("q", q.q) });
  for (const v of q.statuses) chips.push({ label: v, href: without("statuses", v) });
  for (const v of q.brands) chips.push({ label: v, href: without("brands", v) });
  for (const v of q.bodyTypes) chips.push({ label: v, href: without("bodyTypes", v) });
  for (const v of q.fuelTypes) chips.push({ label: v, href: without("fuelTypes", v) });
  for (const v of q.transmissions) chips.push({ label: v, href: without("transmissions", v) });
  for (const v of q.conditions) chips.push({ label: v, href: without("conditions", v) });
  if (q.minPrice !== undefined)
    chips.push({
      label: `From ${formatPrice(q.minPrice, regional)}`,
      href: without("minPrice", q.minPrice),
    });
  if (q.maxPrice !== undefined)
    chips.push({
      label: `Up to ${formatPrice(q.maxPrice, regional)}`,
      href: without("maxPrice", q.maxPrice),
    });
  if (q.minYear !== undefined)
    chips.push({ label: `From ${q.minYear}`, href: without("minYear", q.minYear) });
  if (q.maxYear !== undefined)
    chips.push({ label: `Up to ${q.maxYear}`, href: without("maxYear", q.maxYear) });
  if (q.maxMileage !== undefined)
    chips.push({
      label: `Up to ${formatMileage(q.maxMileage, regional.mileageUnit, regional.locale)}`,
      href: without("maxMileage", q.maxMileage),
    });
  return chips;
}

export function ActiveFilters({
  query,
  regional,
}: {
  query: InventoryQuery;
  regional: SiteSettings["regional"];
}) {
  const chips = activeFilterChips(query, regional);
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
      {chips.map((chip) => (
        <Link
          key={chip.href + chip.label}
          href={chip.href}
          scroll={false}
          className="border-electric-500/40 bg-electric-500/10 text-electric-300 hover:bg-electric-500/20 inline-flex h-8 items-center gap-1.5 rounded-full border pr-2 pl-3 text-sm transition-colors"
        >
          {chip.label}
          <span aria-hidden className="text-base leading-none">
            ×
          </span>
          <span className="sr-only">(remove filter)</span>
        </Link>
      ))}
      <Link
        href={clearFiltersHref(query)}
        scroll={false}
        className="text-text-muted hover:text-text px-2 text-sm font-medium underline-offset-4 hover:underline"
      >
        Clear all
      </Link>
    </div>
  );
}
