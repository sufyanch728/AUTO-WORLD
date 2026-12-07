import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { ENQUIRY_TONE } from "@/components/admin/leads/lead-tones";
import {
  FilterForm,
  filterSelectClass,
  hrefWith,
  StatusTabs,
} from "@/components/admin/list-controls";
import { Pagination } from "@/components/cars/pagination";
import { Badge } from "@/components/ui/badge";
import { ENQUIRY_STATUSES } from "@/config/constants";
import { requireAdmin } from "@/lib/admin-session";
import { formatDateTime } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { listEnquiries } from "@/services/admin-leads";
import { enquiryListQuerySchema, type EnquiryListQuery } from "@/validations/admin-leads";

export const metadata: Metadata = { title: "Enquiries" };

/** Enquiry queue, newest first (FR-CRM-001, 002). */
export default function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Enquiries searchParams={searchParams} />
    </Suspense>
  );
}

const first = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Enquiries({
  searchParams,
}: {
  searchParams: PageProps<"/admin/enquiries">["searchParams"];
}) {
  await requireAdmin("/admin/enquiries");
  const raw = await searchParams;
  const query = enquiryListQuerySchema.parse({
    q: first(raw.q),
    status: first(raw.status),
    type: first(raw.type),
    from: first(raw.from),
    to: first(raw.to),
    page: first(raw.page),
  });
  const settings = await getSiteSettings();
  const { items, meta, counts } = await listEnquiries(query, settings.regional);
  const href = (patch: Partial<EnquiryListQuery>) =>
    hrefWith("/admin/enquiries", { ...query, page: 1, ...patch });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const filtered = Boolean(query.q || query.from || query.to || query.type !== "all");

  return (
    <>
      <AdminPageHeader title="Enquiries" description="Messages from the website, newest first." />
      <div className="mb-6 space-y-4">
        <StatusTabs
          current={query.status}
          hrefFor={(status) => href({ status: status as EnquiryListQuery["status"] })}
          tabs={[
            { value: "all", label: "All", count: total },
            ...ENQUIRY_STATUSES.map((s) => ({ value: s, label: s, count: counts[s] ?? 0 })),
          ]}
        />
        <FilterForm
          action="/admin/enquiries"
          hidden={{ status: query.status }}
          q={query.q}
          searchLabel="Name, email or phone"
          from={query.from}
          to={query.to}
          dateLabel="Received"
          clearHref={filtered ? hrefWith("/admin/enquiries", { status: query.status }) : undefined}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-type" className="text-text-subtle text-xs">
              Type
            </label>
            <select
              id="filter-type"
              name="type"
              defaultValue={query.type}
              className={filterSelectClass()}
            >
              <option value="all">All types</option>
              <option value="vehicle">About a vehicle</option>
              <option value="general">General</option>
            </select>
          </div>
        </FilterForm>
      </div>

      {items.length === 0 ? (
        <div className="border-line rounded-card border border-dashed p-10 text-center">
          <p className="font-medium">
            {filtered || query.status !== "all" ? "No enquiries match." : "No enquiries yet."}
          </p>
        </div>
      ) : (
        <div className="border-line rounded-card overflow-x-auto border">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="bg-ink-900 text-text-subtle text-xs tracking-wide uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  From
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  About
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Received
                </th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {items.map((e) => (
                <tr key={e.id} className="hover:bg-ink-900/60">
                  <td className="px-4 py-3">
                    <Link href={`/admin/enquiries/${e.id}`} className="font-medium hover:underline">
                      {e.name}
                    </Link>
                    <p className="text-text-subtle text-xs">
                      {[e.phone, e.email].filter(Boolean).join(" · ")}
                    </p>
                  </td>
                  <td className="text-text-muted px-4 py-3">
                    {e.carTitle ?? "General enquiry"}
                    {e.hasNote && <span className="text-text-subtle ml-2 text-xs">· note</span>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={ENQUIRY_TONE[e.status]}>{e.status}</Badge>
                  </td>
                  <td className="text-text-muted px-4 py-3 whitespace-nowrap">
                    {formatDateTime(e.createdAt, settings.regional)}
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
