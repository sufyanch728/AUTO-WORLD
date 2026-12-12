import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin-session";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { getDashboardSummary, UPCOMING_DAYS } from "@/services/admin-dashboard";

export const metadata: Metadata = { title: "Dashboard" };

/** Dashboard (FR-ADM-001, 002): listing and lead counts, recent enquiries, upcoming test drives. */
export default function DashboardPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function Stat({
  label,
  value,
  href,
  highlight,
}: {
  label: string;
  value: number;
  href?: string;
  highlight?: boolean;
}) {
  const body = (
    <>
      <p className="text-text-muted text-sm">{label}</p>
      <p
        className={cn(
          "mt-1 text-3xl font-bold tabular-nums",
          highlight && value > 0 && "text-electric-400",
        )}
      >
        {value}
      </p>
    </>
  );
  const className = "border-line bg-ink-900 rounded-card block border p-5";
  return href ? (
    <Link href={href} className={cn(className, "hover:border-electric-500/50 transition-colors")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

async function Dashboard() {
  const admin = await requireAdmin("/admin");
  const [summary, settings] = await Promise.all([getDashboardSummary(), getSiteSettings()]);
  const { regional } = settings;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminPageHeader
          title={`Welcome, ${admin.name.split(" ")[0]}`}
          description="Your dealership at a glance."
        />
        <ButtonLink href="/admin/cars/new" className="mb-6 sm:mb-0">
          Add vehicle
        </ButtonLink>
      </div>

      <section
        aria-label="Summary"
        className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6"
      >
        <Stat
          label="Available"
          value={summary.cars.Available}
          href="/admin/cars?status=Available"
        />
        <Stat label="Reserved" value={summary.cars.Reserved} href="/admin/cars?status=Reserved" />
        <Stat label="Sold" value={summary.cars.Sold} href="/admin/cars?status=Sold" />
        <Stat label="Drafts" value={summary.cars.Draft} href="/admin/cars?status=Draft" />
        <Stat
          label="New enquiries"
          value={summary.newEnquiries}
          href="/admin/enquiries?status=New"
          highlight
        />
        <Stat
          label="Pending test drives"
          value={summary.pendingTestDrives}
          href="/admin/test-drives?status=Pending"
          highlight
        />
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section
          aria-labelledby="recent-title"
          className="border-line bg-ink-900 rounded-card border p-5 sm:p-6"
        >
          <h2 id="recent-title" className="font-semibold">
            Recent enquiries
          </h2>
          {summary.recentEnquiries.length === 0 ? (
            <p className="text-text-subtle mt-3 text-sm">No enquiries yet.</p>
          ) : (
            <ul className="divide-line mt-3 divide-y">
              {summary.recentEnquiries.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <Link href={`/admin/enquiries/${e.id}`} className="font-medium hover:underline">
                      {e.name}
                    </Link>
                    <p className="text-text-muted truncate">{e.carTitle ?? "General enquiry"}</p>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <Badge tone={e.status === "New" ? "success" : "neutral"}>{e.status}</Badge>
                    <p className="text-text-subtle mt-1 text-xs">
                      {formatDateTime(e.createdAt, regional, "short")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="upcoming-title"
          className="border-line bg-ink-900 rounded-card border p-5 sm:p-6"
        >
          <h2 id="upcoming-title" className="font-semibold">
            Confirmed test drives, next {UPCOMING_DAYS} days
          </h2>
          {summary.upcomingTestDrives.length === 0 ? (
            <p className="text-text-subtle mt-3 text-sm">None scheduled.</p>
          ) : (
            <ul className="divide-line mt-3 divide-y">
              {summary.upcomingTestDrives.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/test-drives/${t.id}`}
                      className="font-medium hover:underline"
                    >
                      {t.name}
                    </Link>
                    <p className="text-text-muted truncate">{t.carTitle}</p>
                    {t.carStatus !== "Available" && (
                      // FR-ADM-012: the car left Available after the request was made.
                      <p className="text-warning mt-0.5 text-xs">
                        Car is now{" "}
                        {t.carStatus === "Deleted" ? "deleted" : t.carStatus.toLowerCase()}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <p className="tabular-nums">
                      {formatDateTime(
                        t.requestedAt,
                        { locale: regional.locale, timezone: t.timezone },
                        "short",
                      )}
                    </p>
                    <a href={`tel:${t.phone}`} className="text-text-subtle hover:text-text text-xs">
                      {t.phone}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
