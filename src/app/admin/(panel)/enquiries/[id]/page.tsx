import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { LeadActions, type LeadAction } from "@/components/admin/leads/lead-actions";
import { ENQUIRY_TONE } from "@/components/admin/leads/lead-tones";
import { ContactCard, LinkedCarCard } from "@/components/admin/leads/lead-details";
import { StatusHistory } from "@/components/admin/status-history";
import { Badge } from "@/components/ui/badge";
import { ENQUIRY_TRANSITIONS, type EnquiryStatus } from "@/config/constants";
import { requireAdmin } from "@/lib/admin-session";
import { formatDateTime } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { getEnquiry } from "@/services/admin-leads";

export const metadata: Metadata = { title: "Enquiry" };

const ENQUIRY_SOURCE_LABEL: Record<string, string> = {
  contact_page: "contact page",
  vehicle_detail: "vehicle page",
  chatbot: "chat assistant",
};

const LABELS: Record<EnquiryStatus, string> = {
  New: "Mark as new (not spam)",
  Contacted: "Mark contacted",
  Closed: "Close",
  Spam: "Mark as spam",
};

/** One enquiry: contact details, message, linked vehicle, status and note (FR-CRM-003, 004). */
export default function EnquiryPage({ params }: PageProps<"/admin/enquiries/[id]">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Enquiry params={params} />
    </Suspense>
  );
}

async function Enquiry({ params }: { params: PageProps<"/admin/enquiries/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/enquiries/${id}`);
  const [enquiry, settings] = await Promise.all([getEnquiry(id), getSiteSettings()]);
  if (!enquiry) {
    return (
      <>
        <AdminPageHeader title="Enquiry not found" description="It may have been deleted." />
        <Link href="/admin/enquiries" className="text-electric-400 hover:underline">
          Back to enquiries
        </Link>
      </>
    );
  }

  const actions: LeadAction[] = ENQUIRY_TRANSITIONS[enquiry.status].map((to) => ({
    to,
    label: enquiry.status === "Closed" && to === "Contacted" ? "Re-open" : LABELS[to],
    primary: to === "Contacted" && enquiry.status === "New",
  }));

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-text-subtle mb-2 text-sm">
        <Link href="/admin/enquiries" className="hover:text-text">
          Enquiries
        </Link>{" "}
        / <span className="text-text-muted">{enquiry.name}</span>
      </nav>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{enquiry.name}</h1>
        <Badge tone={ENQUIRY_TONE[enquiry.status]}>{enquiry.status}</Badge>
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section
            aria-labelledby="message-title"
            className="border-line bg-ink-900 rounded-card border p-5 sm:p-6"
          >
            <h2 id="message-title" className="font-semibold">
              {enquiry.type === "vehicle" ? "Vehicle enquiry" : "General enquiry"}
            </h2>
            <p className="text-text-subtle mt-0.5 text-xs">
              Received {formatDateTime(enquiry.createdAt, settings.regional)} from the{" "}
              {ENQUIRY_SOURCE_LABEL[enquiry.source] ?? "website"}
              {enquiry.consentAt ? " · consent given" : ""}
            </p>
            {/* Customer text is shown as plain text, never as HTML. */}
            <p className="mt-4 leading-relaxed whitespace-pre-line">{enquiry.message}</p>
          </section>
          <ContactCard
            name={enquiry.name}
            phone={enquiry.phone}
            email={enquiry.email}
            subject={enquiry.car ? `Your enquiry about the ${enquiry.car.title}` : "Your enquiry"}
          />
          {enquiry.car && <LinkedCarCard car={enquiry.car} regional={settings.regional} />}
        </div>

        <aside className="space-y-6">
          <LeadActions
            endpoint={`/api/admin/enquiries/${enquiry.id}`}
            listHref="/admin/enquiries"
            noun="enquiry"
            updatedAt={enquiry.updatedAt}
            actions={actions}
            adminNote={enquiry.adminNote}
          />
          <StatusHistory entries={enquiry.statusHistory} regional={settings.regional} />
        </aside>
      </div>
    </>
  );
}
