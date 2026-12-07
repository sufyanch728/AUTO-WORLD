import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { TEST_DRIVE_TONE } from "@/components/admin/leads/lead-tones";
import { FilterForm, hrefWith, StatusTabs } from "@/components/admin/list-controls";
import { Pagination } from "@/components/cars/pagination";
import { Badge } from "@/components/ui/badge";
import { TEST_DRIVE_STATUSES } from "@/config/constants";
import { requireAdmin } from "@/lib/admin-session";
import { formatDateTime } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { listTestDrives } from "@/services/admin-leads";
import { testDriveListQuerySchema, type TestDriveListQuery } from "@/validations/admin-leads";

export const metadata: Metadata = { title: "Test drives" };

/** Test-drive queue (FR-CRM-005, FR-ADM-012 flags). Open requests list in appointment order. */
export default function TestDrivesPage({ searchParams }: PageProps<"/admin/test-drives">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <TestDrives searchParams={searchParams} />
    </Suspense>
  );
}

const first = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function TestDrives({
  searchParams,
}: {
  searchParams: PageProps<"/admin/test-drives">["searchParams"];
}) {
  await requireAdmin("/admin/test-drives");
  const raw = await searchParams;
  const query = testDriveListQuerySchema.parse({
    q: first(raw.q),
    status: first(raw.status) ?? "open",
    from: first(raw.from),
    to: first(raw.to),
    page: first(raw.page),
  });
  const settings = await getSiteSettings();
  const { items, meta, counts } = await listTestDrives(query, settings.regional);
  // "open" is the default view, so it is left out of the URL; "All" needs a value that
  // survives hrefWith (which drops "all") and parses back to "all".
  const href = (patch: Partial<TestDriveListQuery>) => {
    const next = { ...query, page: 1, ...patch };
    return hrefWith("/admin/test-drives", {
      ...next,
      status:
        next.status === "open" ? undefined : next.status === "all" ? "all-requests" : next.status,
    });
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const filtered = Boolean(query.q || query.from || query.to);

  return (
    <>
      <AdminPageHeader
        title="Test drives"
        description="Requests are Pending until you confirm them. Times are in the business timezone."
      />
      <div className="mb-6 space-y-4">
        <StatusTabs
          current={query.status}
          hrefFor={(status) => href({ status: status as TestDriveListQuery["status"] })}
          tabs={[
            {
              value: "open",
              label: "Open",
              count: (counts.Pending ?? 0) + (counts.Confirmed ?? 0),
            },
            ...TEST_DRIVE_STATUSES.map((s) => ({ value: s, label: s, count: counts[s] ?? 0 })),
            { value: "all", label: "All", count: total },
          ]}
        />
        <FilterForm
          action="/admin/test-drives"
          hidden={{
            status:
              query.status === "open" ? "" : query.status === "all" ? "all-requests" : query.status,
          }}
          q={query.q}
          searchLabel="Name or phone"
          from={query.from}
          to={query.to}
          dateLabel="Requested"
          clearHref={filtered ? href({ q: "", from: undefined, to: undefined }) : undefined}
        />
      </div>

      {items.length === 0 ? (
        <div className="border-line rounded-card border border-dashed p-10 text-center">
          <p className="font-medium">No test-drive requests match.</p>
        </div>
      ) : (
        <div className="border-line rounded-card overflow-x-auto border">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="bg-ink-900 text-text-subtle text-xs tracking-wide uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Requested time
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Customer
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Vehicle
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {items.map((t) => (
                <tr key={t.id} className="hover:bg-ink-900/60">
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                    <Link
                      href={`/admin/test-drives/${t.id}`}
                      className="font-medium hover:underline"
                    >
                      {formatDateTime(
                        t.requestedAt,
                        { locale: settings.regional.locale, timezone: t.timezone },
                        "short",
                      )}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p>{t.name}</p>
                    <p className="text-text-subtle text-xs">{t.phone}</p>
                  </td>
                  <td className="text-text-muted px-4 py-3">
                    {t.carTitle}
                    {t.flagged && (
                      // FR-ADM-012: the car left Available while this request is open.
                      <p className="text-warning text-xs">
                        Car is now{" "}
                        {t.carStatus === "Deleted" ? "deleted" : t.carStatus.toLowerCase()}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={TEST_DRIVE_TONE[t.status]}>{t.status}</Badge>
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
            hrefFor={(page) => href({ page })}
          />
        </div>
      )}
    </>
  );
}
