import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin-session";
import { cn } from "@/lib/cn";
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

const when = (iso: string, timeZone?: string) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone && { timeZone }),
  }).format(new Date(iso));

async function Dashboard() {
  const admin = await requireAdmin("/admin");
  const summary = await getDashboardSummary();

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminPageHeader
          title={`Welcome, ${admin.name.split(" ")[0]}`}
          description="Your dealership at a glance."
        />
        <ButtonLink href="/admin/cars/new">Add vehicle</ButtonLink>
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
        <Stat label="New enquiries" value={summary.newEnquiries} highlight />
        <Stat label="Pending test drives" value={summary.pendingTestDrives} highlight />
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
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
                <li key={e.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{e.name}</p>
                    <p className="text-text-muted truncate">{e.carTitle ?? "General enquiry"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge tone={e.status === "New" ? "success" : "neutral"}>{e.status}</Badge>
                    <p className="text-text-subtle mt-1 text-xs">{when(e.createdAt)}</p>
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
                <li key={t.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{t.name}</p>
                    <p className="text-text-muted truncate">{t.carTitle}</p>
                    {t.carStatus !== "Available" && (
                      // FR-ADM-012: the car left Available after the request was made.
                      <p className="text-warning mt-0.5 text-xs">
                        Car is now{" "}
                        {t.carStatus === "Deleted" ? "deleted" : t.carStatus.toLowerCase()}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular-nums">{when(t.requestedAt, t.timezone)}</p>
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
