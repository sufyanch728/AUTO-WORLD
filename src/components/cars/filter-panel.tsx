"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { BODY_TYPES, CONDITIONS, FUEL_TYPES, PAGINATION, TRANSMISSIONS } from "@/config/constants";
import {
  INVENTORY_PATH,
  INVENTORY_PARAMS,
  MILEAGE_STEPS,
  PUBLIC_STATUS_FILTERS,
} from "@/config/inventory";
import { cn } from "@/lib/cn";
import type { FacetCount } from "@/services/cars";
import type { InventoryQuery } from "@/validations/inventory";
import { useInventoryNav } from "./inventory-transition";

const P = INVENTORY_PARAMS;

type Props = {
  query: InventoryQuery;
  brands: FacetCount[];
  bodyTypes: FacetCount[];
  showStatus: boolean;
  mileageUnit: "km" | "mi";
  currency: string;
  yearRange: { min: number; max: number };
  activeCount: number;
  clearHref: string;
};

/** Builds a clean /cars URL from the form, dropping empty fields and resetting the page. */
export function formToHref(form: HTMLFormElement): string {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string" && value.trim() !== "" && name !== P.page) {
      params.append(name, value.trim());
    }
  }
  const qs = params.toString();
  return qs ? `${INVENTORY_PATH}?${qs}` : INVENTORY_PATH;
}

/**
 * Search and filters (FR-CAT-003 to 005, 007, 012). A real GET form, so it works without
 * JavaScript; with JavaScript, checkboxes and selects apply at once and the URL is kept
 * free of empty values. Text and number fields apply on Enter or with the Apply button.
 */
export function FilterPanel(props: Props) {
  const { query, activeCount, clearHref } = props;
  const { navigate, isPending } = useInventoryNav();
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div>
      {/* Mobile toggle; the panel is always visible from lg up. */}
      <Button
        variant="secondary"
        className="w-full lg:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Hide filters" : "Search and filters"}
        {activeCount > 0 && (
          <span className="bg-electric-500 text-ink-950 grid min-w-5 place-items-center rounded-full px-1.5 text-xs leading-5">
            {activeCount}
          </span>
        )}
      </Button>

      <form
        id={panelId}
        role="search"
        aria-label="Search and filter cars"
        method="get"
        action={INVENTORY_PATH}
        // Re-mount when the URL changes so fields reflect the current search.
        key={JSON.stringify(query)}
        onSubmit={(e) => {
          e.preventDefault();
          navigate(formToHref(e.currentTarget));
        }}
        onChange={(e) => {
          const t = e.target;
          const applyNow =
            (t instanceof HTMLInputElement && t.type === "checkbox") ||
            t instanceof HTMLSelectElement;
          if (applyNow) e.currentTarget.requestSubmit();
        }}
        className={cn("mt-4 space-y-7 lg:mt-0 lg:block", !open && "hidden")}
      >
        {/* Sort and page size travel with the filters. */}
        {query.sort !== "newest" && <input type="hidden" name={P.sort} value={query.sort} />}
        {query.pageSize !== PAGINATION.defaultPageSize && (
          <input type="hidden" name={P.pageSize} value={query.pageSize} />
        )}

        <Field label="Keyword" htmlFor="f-q">
          <input
            id="f-q"
            type="search"
            name={P.query}
            defaultValue={query.q ?? ""}
            maxLength={100}
            placeholder="Make, model or title"
            className={inputClass}
          />
        </Field>

        <Fieldset legend={`Price (${props.currency})`}>
          <div className="grid grid-cols-2 gap-3">
            <NumberInput
              name={P.minPrice}
              label="Minimum price"
              placeholder="Min"
              value={query.minPrice}
            />
            <NumberInput
              name={P.maxPrice}
              label="Maximum price"
              placeholder="Max"
              value={query.maxPrice}
            />
          </div>
        </Fieldset>

        <Fieldset legend="Model year">
          <div className="grid grid-cols-2 gap-3">
            <YearSelect
              name={P.minYear}
              label="From year"
              value={query.minYear}
              range={props.yearRange}
            />
            <YearSelect
              name={P.maxYear}
              label="To year"
              value={query.maxYear}
              range={props.yearRange}
            />
          </div>
        </Fieldset>

        <Field label={`Maximum mileage`} htmlFor="f-mileage">
          <select
            id="f-mileage"
            name={P.maxMileage}
            defaultValue={query.maxMileage ?? ""}
            className={inputClass}
          >
            <option value="">Any</option>
            {MILEAGE_STEPS.map((m) => (
              <option key={m} value={m}>
                Up to {m.toLocaleString("en")} {props.mileageUnit}
              </option>
            ))}
            {query.maxMileage !== undefined &&
              !(MILEAGE_STEPS as readonly number[]).includes(query.maxMileage) && (
                <option value={query.maxMileage}>
                  Up to {query.maxMileage.toLocaleString("en")} {props.mileageUnit}
                </option>
              )}
          </select>
        </Field>

        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={isPending}>
            Apply
          </Button>
          {activeCount > 0 && (
            <a
              href={clearHref}
              onClick={(e) => {
                e.preventDefault();
                navigate(clearHref);
              }}
              className="text-text-muted hover:text-text inline-flex h-11 items-center px-3 text-sm font-medium underline-offset-4 hover:underline"
            >
              Clear all
            </a>
          )}
        </div>

        {props.showStatus && (
          <Checkboxes
            legend="Availability"
            name={P.status}
            options={PUBLIC_STATUS_FILTERS.map((s) => ({ value: s }))}
            selected={query.statuses}
          />
        )}
        <Checkboxes
          legend="Brand"
          name={P.brand}
          options={withSelected(props.brands, query.brands)}
          selected={query.brands}
        />
        <Checkboxes
          legend="Body type"
          name={P.bodyType}
          options={withSelected(props.bodyTypes, query.bodyTypes, BODY_TYPES)}
          selected={query.bodyTypes}
        />
        <Checkboxes
          legend="Fuel type"
          name={P.fuelType}
          options={FUEL_TYPES.map((v) => ({ value: v }))}
          selected={query.fuelTypes}
        />
        <Checkboxes
          legend="Transmission"
          name={P.transmission}
          options={TRANSMISSIONS.map((v) => ({ value: v }))}
          selected={query.transmissions}
        />
        <Checkboxes
          legend="Condition"
          name={P.condition}
          options={CONDITIONS.map((v) => ({ value: v }))}
          selected={query.conditions}
        />
      </form>
    </div>
  );
}

/** Facet options plus any selected value that has no listings right now. */
function withSelected(
  facets: FacetCount[],
  selected: readonly string[],
  order?: readonly string[],
): Array<{ value: string; count?: number }> {
  const options: Array<{ value: string; count?: number }> = facets.map((f) => ({ ...f }));
  for (const s of selected) {
    if (!options.some((o) => o.value === s)) options.push({ value: s, count: 0 });
  }
  return order ? options.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value)) : options;
}

const inputClass =
  "bg-ink-950 border-navy-700 text-text placeholder:text-text-subtle focus:border-electric-500 h-11 w-full rounded-xl border px-3.5 text-sm transition-colors outline-none";

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="text-text-subtle mb-2 block text-xs font-semibold tracking-[0.15em] uppercase"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function Fieldset({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="text-text-subtle mb-2 block text-xs font-semibold tracking-[0.15em] uppercase">
        {legend}
      </legend>
      {children}
    </fieldset>
  );
}

function NumberInput({
  name,
  label,
  placeholder,
  value,
}: {
  name: string;
  label: string;
  placeholder: string;
  value?: number;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      step={1}
      name={name}
      aria-label={label}
      placeholder={placeholder}
      defaultValue={value ?? ""}
      className={inputClass}
    />
  );
}

function YearSelect({
  name,
  label,
  value,
  range,
}: {
  name: string;
  label: string;
  value?: number;
  range: { min: number; max: number };
}) {
  const years: number[] = [];
  for (let y = range.max; y >= range.min; y--) years.push(y);
  return (
    <select name={name} aria-label={label} defaultValue={value ?? ""} className={inputClass}>
      <option value="">Any</option>
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  );
}

function Checkboxes({
  legend,
  name,
  options,
  selected,
}: {
  legend: string;
  name: string;
  options: Array<{ value: string; count?: number }>;
  selected: readonly string[];
}) {
  if (options.length === 0) return null;
  return (
    <fieldset>
      <legend className="text-text-subtle mb-3 block text-xs font-semibold tracking-[0.15em] uppercase">
        {legend}
      </legend>
      <ul className="space-y-1">
        {options.map((o) => (
          <li key={o.value}>
            <label className="hover:bg-navy-850 has-[:checked]:text-text text-text-muted flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors">
              <input
                type="checkbox"
                name={name}
                value={o.value}
                defaultChecked={selected.includes(o.value)}
                className="accent-electric-500 size-4"
              />
              <span className="flex-1">{o.value}</span>
              {o.count !== undefined && (
                <span className="text-text-subtle text-xs tabular-nums">{o.count}</span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
