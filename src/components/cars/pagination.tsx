import Link from "next/link";
import { cn } from "@/lib/cn";

/** Page numbers to show: first, last, and a window around the current page. */
export function pageWindow(current: number, total: number, radius = 1): Array<number | "gap"> {
  const pages = new Set([1, total]);
  for (let p = current - radius; p <= current + radius; p++) if (p >= 1 && p <= total) pages.add(p);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

const item =
  "grid h-10 min-w-10 place-items-center rounded-full px-3 text-sm font-medium tabular-nums transition-colors";

/** Server-rendered page links (FR-CAT-001); each page has its own shareable URL. */
export function Pagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link
          href={hrefFor(page - 1)}
          className={cn(item, "text-text-muted hover:bg-navy-850 hover:text-text")}
        >
          <span aria-hidden>←</span>
          <span className="sr-only">Previous page</span>
        </Link>
      ) : (
        <span aria-hidden className={cn(item, "text-text-subtle/50")}>
          ←
        </span>
      )}
      <ul className="flex items-center gap-1.5">
        {pageWindow(page, totalPages).map((p, i) =>
          p === "gap" ? (
            <li key={`gap-${i}`} aria-hidden className="text-text-subtle px-1">
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={hrefFor(p)}
                aria-current={p === page ? "page" : undefined}
                aria-label={`Page ${p}`}
                className={cn(
                  item,
                  p === page
                    ? "bg-electric-500 text-ink-950"
                    : "text-text-muted hover:bg-navy-850 hover:text-text",
                )}
              >
                {p}
              </Link>
            </li>
          ),
        )}
      </ul>
      {page < totalPages ? (
        <Link
          href={hrefFor(page + 1)}
          className={cn(item, "text-text-muted hover:bg-navy-850 hover:text-text")}
        >
          <span aria-hidden>→</span>
          <span className="sr-only">Next page</span>
        </Link>
      ) : (
        <span aria-hidden className={cn(item, "text-text-subtle/50")}>
          →
        </span>
      )}
    </nav>
  );
}
