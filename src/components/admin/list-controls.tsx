import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Status tabs and a GET filter form for the admin queues (FR-CRM-002, 005, FR-ADM-013). */

export function hrefWith(
  base: string,
  params: Record<string, string | number | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "" || value === "all" || (key === "page" && value === 1)) {
      continue;
    }
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${base}?${qs}` : base;
}

export function StatusTabs({
  tabs,
  current,
  hrefFor,
}: {
  tabs: Array<{ value: string; label: string; count?: number }>;
  current: string;
  hrefFor: (value: string) => string;
}) {
  return (
    <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link
          key={t.value}
          href={hrefFor(t.value)}
          aria-current={current === t.value ? "page" : undefined}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
            current === t.value
              ? "border-electric-500/60 bg-electric-500/15 text-text"
              : "border-line text-text-muted hover:text-text",
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span className="text-text-subtle ml-1 tabular-nums">{t.count}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}

const control =
  "bg-ink-950 border-line focus:border-electric-400 rounded-xl border px-3 py-2 text-sm focus:outline-none";

export function FilterForm({
  action,
  hidden,
  q,
  searchLabel,
  from,
  to,
  dateLabel,
  children,
  clearHref,
}: {
  action: string;
  hidden: Record<string, string>;
  q: string;
  searchLabel: string;
  from?: string;
  to?: string;
  dateLabel: string;
  children?: React.ReactNode;
  clearHref?: string;
}) {
  return (
    <form role="search" action={action} className="flex flex-wrap items-end gap-3">
      {Object.entries(hidden).map(([k, v]) =>
        v && v !== "all" ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-q" className="text-text-subtle text-xs">
          {searchLabel}
        </label>
        <input
          id="filter-q"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={100}
          className={cn(control, "w-56")}
        />
      </div>
      {children}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-from" className="text-text-subtle text-xs">
          {dateLabel} from
        </label>
        <input id="filter-from" name="from" type="date" defaultValue={from} className={control} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-to" className="text-text-subtle text-xs">
          to
        </label>
        <input id="filter-to" name="to" type="date" defaultValue={to} className={control} />
      </div>
      <button type="submit" className={buttonClasses("secondary", "sm", "h-10")}>
        Apply
      </button>
      {clearHref && (
        <Link href={clearHref} className="text-text-subtle hover:text-text pb-2 text-sm">
          Clear
        </Link>
      )}
    </form>
  );
}

export function filterSelectClass() {
  return control;
}
