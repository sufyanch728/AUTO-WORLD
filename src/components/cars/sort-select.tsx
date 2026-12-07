"use client";

import { INVENTORY_SORTS, type InventorySort } from "@/config/inventory";
import { useInventoryNav } from "./inventory-transition";

/**
 * Sort control (FR-CAT-006). Each option already knows its URL, built on the server,
 * so changing the sort keeps every filter and returns to page 1.
 */
export function SortSelect({
  value,
  hrefs,
}: {
  value: InventorySort;
  hrefs: Record<InventorySort, string>;
}) {
  const { navigate } = useInventoryNav();
  return (
    <label className="text-text-muted flex items-center gap-2 text-sm">
      <span className="whitespace-nowrap">Sort by</span>
      <select
        value={value}
        onChange={(e) => navigate(hrefs[e.target.value as InventorySort])}
        className="bg-ink-950 border-navy-700 text-text focus:border-electric-500 h-10 rounded-xl border px-3 text-sm outline-none"
      >
        {(Object.keys(INVENTORY_SORTS) as InventorySort[]).map((s) => (
          <option key={s} value={s}>
            {INVENTORY_SORTS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}
