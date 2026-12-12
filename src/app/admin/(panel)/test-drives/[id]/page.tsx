import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { LeadActions, type LeadAction } from "@/components/admin/leads/lead-actions";
import { ContactCard, LinkedCarCard } from "@/components/admin/leads/lead-details";
import { TEST_DRIVE_TONE } from "@/components/admin/leads/lead-tones";
import { StatusHistory } from "@/components/admin/status-history";
import { Badge } from "@/components/ui/badge";
import { TEST_DRIVE_TRANSITIONS, type TestDriveStatus } from "@/config/constants";
import { requireAdmin } from "@/lib/admin-session";
import { formatDateTime } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { getTestDrive } from "@/services/admin-leads";

export const metadata: Metadata = { title: "Test drive" };

const LABELS: Record<TestDriveStatus, string> = {
  Pending: "Pending",
  Confirmed: "Confirm",
  Rejected: "Reject",
  Cancelled: "Cancel",
  Completed: "Mark completed",
};

/** One test-drive request (FR-CRM-006, 008, 009, FR-ADM-012). */
export default function TestDrivePage({ params }: PageProps<"/admin/test-drives/[id]">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <TestDrive params={params} />
    </Suspense>
  );
}

async function now(): Promise<number> {
  await connection();
  return Date.now();
}

async function TestDrive({ params }: { params: PageProps<"/admin/test-drives/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/test-drives/${id}`);
  const settings = await getSiteSettings();
  const [drive, nowMs] = await Promise.all([
    getTestDrive(id, settings.testDrivePolicy.slotMinutes),
    now(),
  ]);
  if (!drive) {
    return (
      <>
        <AdminPageHeader title="Request not found" description="It may have been deleted." />
        <Link href="/admin/test-drives" className="text-electric-400 hover:underline">
          Back to test drives
        </Link>
      </>
    );
  }

  const zone = { locale: settings.regional.locale, timezone: drive.timezone };
  const when = formatDateTime(drive.requestedAt, zone);
  const started = nowMs >= new Date(drive.requestedAt).getTime();
  const carState = drive.car?.kind === "live" ? drive.car.status.toLowerCase() : "deleted";

  const actions: LeadAction[] = TEST_DRIVE_TRANSITIONS[drive.status].map((to) => ({
    to,
    label: LABELS[to],
    primary: to === "Confirmed" || to === "Completed",
    ...(to === "Completed" &&
      !started && { disabledReason: "Available once the test drive has started." }),
    ...(to === "Confirmed" &&
      drive.flagged && {
        confirm: {
          title: "Confirm this test drive?",
          body: <p>The car is now {carState}. Make sure the customer knows before you confirm.</p>,
          confirmLabel: "Confirm",
          tone: "primary" as const,
        },
      }),
    ...((to === "Rejected" || to === "Cancelled") && {
      confirm: {
        title: `${LABELS[to]} this request?`,
        body: (
          <p>This is final.{drive.email ? " The customer is emailed if email is set up." : ""}</p>
        ),
        confirmLabel: LABELS[to],
      },
    }),
  }));

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-text-subtle mb-2 text-sm">
        <Link href="/admin/test-drives" className="hover:text-text">
          Test drives
        </Link>{" "}
        / <span className="text-text-muted">{drive.name}</span>
      </nav>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{drive.name}</h1>
        <Badge tone={TEST_DRIVE_TONE[drive.status]}>{drive.status}</Badge>
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section
            aria-labelledby="slot-title"
            className="border-line bg-ink-900 rounded-card border p-5 sm:p-6"
          >
            <h2 id="slot-title" className="font-semibold">
              Requested time
            </h2>
            <p className="mt-2 text-xl font-semibold tabular-nums">{when}</p>
            <p className="text-text-subtle mt-1 text-xs">
              {drive.timezone} · {drive.slotMinutes}-minute slot · requested{" "}
              {formatDateTime(drive.createdAt, settings.regional)}
              {drive.source === "chatbot" ? " via the chat assistant" : ""}
              {drive.consentAt ? " · consent given" : ""}
            </p>
            {/* FR-CRM-008: a Pending request is never presented as an appointment. */}
            {drive.status === "Pending" && (
              <p className="text-warning mt-3 text-sm">
                Not confirmed. The customer is waiting to hear from you.
              </p>
            )}
            {drive.flagged && (
              <p
                role="status"
                className="border-warning/40 bg-warning/10 mt-4 rounded-xl border px-4 py-3 text-sm"
              >
                The car is now {carState}. This request was not cancelled automatically: contact the
                customer and update it.
              </p>
            )}
            {drive.overlaps.length > 0 && (
              <div
                role="status"
                className="border-warning/40 bg-warning/10 mt-4 rounded-xl border px-4 py-3 text-sm"
              >
                <p className="font-medium">Overlaps with confirmed test drives for this car:</p>
                <ul className="mt-1 list-disc pl-5">
                  {drive.overlaps.map((o) => (
                    <li key={o.id}>
                      <Link href={`/admin/test-drives/${o.id}`} className="hover:underline">
                        {o.name}, {formatDateTime(o.requestedAt, zone, "short")}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          <ContactCard
            name={drive.name}
            phone={drive.phone}
            email={drive.email}
            subject={`Your test drive${drive.car ? ` – ${drive.car.title}` : ""}`}
          />
          {drive.car && <LinkedCarCard car={drive.car} regional={settings.regional} />}
        </div>

        <aside className="space-y-6">
          <LeadActions
            endpoint={`/api/admin/test-drives/${drive.id}`}
            listHref="/admin/test-drives"
            noun="test-drive request"
            updatedAt={drive.updatedAt}
            actions={actions}
            adminNote={drive.adminNote}
            finalMessage={`This request is ${drive.status.toLowerCase()}; no further changes.`}
          />
          <StatusHistory entries={drive.statusHistory} regional={settings.regional} />
        </aside>
      </div>
    </>
  );
}
