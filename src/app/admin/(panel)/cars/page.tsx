import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { thumbnailUrl } from "@/components/admin/cars/thumbnail";
import { StatusBadge } from "@/components/cars/status-badge";
import { Pagination } from "@/components/cars/pagination";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { CAR_STATUSES } from "@/config/constants";
import { requireAdmin } from "@/lib/admin-session";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { listAdminCars } from "@/services/admin-cars";
import { adminCarListQuerySchema, type AdminCarListQuery } from "@/validations/car";

export const metadata: Metadata = { title: "Vehicles" };

/** Admin vehicle list (FR-ADM-013): every status, search by title or stock number. */
export default function CarsPage({ searchParams }: PageProps<"/admin/cars">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <CarList searchParams={searchParams} />
    </Suspense>
  );
}

function hrefFor(query: AdminCarListQuery, patch: Partial<AdminCarListQuery>): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.status !== "all") params.set("status", next.status);
  if (next.page > 1) params.set("page", String(next.page));
  const qs = params.toString();
  return qs ? `/admin/cars?${qs}` : "/admin/cars";
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

async function CarList({
  searchParams,
}: {
  searchParams: PageProps<"/admin/cars">["searchParams"];
}) {
  await requireAdmin("/admin/cars");
  const raw = await searchParams;
  const query = adminCarListQuerySchema.parse({
    q: typeof raw.q === "string" ? raw.q : undefined,
    status: typeof raw.status === "string" ? raw.status : undefined,
    page: typeof raw.page === "string" ? raw.page : undefined,
  });
  const [{ items, meta, counts }, settings] = await Promise.all([
    listAdminCars(query),
    getSiteSettings(),
  ]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const tabs = [{ value: "all" as const, label: "All", count: all }].concat(
    CAR_STATUSES.map((s) => ({ value: s, label: s, count: counts[s] })) as never,
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminPageHeader
          title="Vehicles"
          description={`${all} listing${all === 1 ? "" : "s"} in total.`}
        />
        <ButtonLink href="/admin/cars/new">Add vehicle</ButtonLink>
      </div>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link
              key={t.value}
              href={hrefFor(query, { status: t.value, page: 1 })}
              aria-current={query.status === t.value ? "page" : undefined}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                query.status === t.value
                  ? "border-electric-500/60 bg-electric-500/15 text-text"
                  : "border-line text-text-muted hover:text-text",
              )}
            >
              {t.label} <span className="text-text-subtle tabular-nums">{t.count}</span>
            </Link>
          ))}
        </nav>
        <form role="search" action="/admin/cars" className="flex gap-2">
          {query.status !== "all" && <input type="hidden" name="status" value={query.status} />}
          <label htmlFor="car-search" className="sr-only">
            Search by title or stock number
          </label>
          <input
            id="car-search"
            name="q"
            type="search"
            defaultValue={query.q}
            maxLength={100}
            placeholder="Title or stock number"
            className="bg-ink-950 border-line focus:border-electric-400 w-64 rounded-full border px-4 py-2 text-sm focus:outline-none"
          />
          <button type="submit" className={buttonClasses("secondary", "sm", "h-auto")}>
            Search
          </button>
        </form>
      </div>

      {items.length === 0 ? (
        <div className="border-line rounded-card border border-dashed p-10 text-center">
          <p className="font-medium">
            {query.q || query.status !== "all" ? "No listings match." : "No listings yet."}
          </p>
          <p className="text-text-muted mt-1 text-sm">
            {query.q || query.status !== "all" ? (
              <Link href="/admin/cars" className="text-electric-400 hover:underline">
                Clear the search and filter
              </Link>
            ) : (
              "Add your first vehicle to get started."
            )}
          </p>
        </div>
      ) : (
        <div className="border-line rounded-card overflow-x-auto border">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-ink-900 text-text-subtle text-xs tracking-wide uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Vehicle
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Stock no.
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Price
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Updated
                </th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {items.map((car) => (
                <tr key={car.id} className="hover:bg-ink-900/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/cars/${car.id}`}
                      className="flex items-center gap-3 font-medium hover:underline"
                    >
                      {car.image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail
                        <img
                          src={thumbnailUrl(car.image.url)}
                          alt=""
                          className="bg-ink-800 h-10 w-14 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <span aria-hidden className="bg-ink-800 h-10 w-14 shrink-0 rounded-md" />
                      )}
                      <span>
                        {car.title}
                        {car.featured && (
                          <span className="text-electric-400 ml-2 text-xs">★ Featured</span>
                        )}
                      </span>
                    </Link>
                  </td>
                  <td className="text-text-muted px-4 py-3">{car.stockNumber ?? "—"}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {car.price !== undefined ? formatPrice(car.price, settings.regional) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={car.status} />
                  </td>
                  <td className="text-text-muted px-4 py-3">
                    {dateFormat.format(new Date(car.updatedAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta.totalPages > 1 && (
        <div className="mt-6">
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            hrefFor={(page) => hrefFor(query, { page })}
          />
        </div>
      )}
    </>
  );
}
