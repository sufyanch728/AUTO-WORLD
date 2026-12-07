import "server-only";
import { carHref } from "@/config/inventory";
import type { SiteSettings } from "@/validations/site-settings";
import { sendEmail } from "./email";
import { formatPrice } from "./format";
import { absoluteUrl } from "./seo";

/** Lead emails (FR-ENQ-007, FR-TD-006). Plain text keeps customer input inert. */

type Snapshot = { title: string; slug: string; price?: number | null } | null | undefined;

export type EnquiryNotice = {
  type: "vehicle" | "general";
  name: string;
  email?: string;
  phone?: string;
  message: string;
  carSnapshot?: Snapshot;
};

export type TestDriveNotice = {
  name: string;
  email?: string;
  phone: string;
  requestedAt: Date;
  timezone: string;
  carSnapshot: NonNullable<Snapshot>;
};

function carLines(car: Snapshot, settings: SiteSettings): string[] {
  if (!car) return [];
  return [
    `Vehicle: ${car.title}`,
    ...(typeof car.price === "number"
      ? [`Price: ${formatPrice(car.price, settings.regional)}`]
      : []),
    `Link: ${absoluteUrl(carHref(car.slug))}`,
  ];
}

export function formatRequestedTime(at: Date, settings: SiteSettings, timeZone: string): string {
  return new Intl.DateTimeFormat(settings.regional.locale, {
    dateStyle: "full",
    timeStyle: "short",
    timeZone,
  }).format(at);
}

export function enquiryNotificationEmail(lead: EnquiryNotice, settings: SiteSettings) {
  const subject =
    lead.type === "vehicle" && lead.carSnapshot
      ? `New enquiry: ${lead.carSnapshot.title}`
      : "New general enquiry";
  const text = [
    `A new ${lead.type} enquiry arrived on the ${settings.identity.dealershipName} website.`,
    "",
    ...carLines(lead.carSnapshot, settings),
    `Name: ${lead.name}`,
    ...(lead.email ? [`Email: ${lead.email}`] : []),
    ...(lead.phone ? [`Phone: ${lead.phone}`] : []),
    "",
    "Message:",
    lead.message,
    "",
    "Manage it in the admin enquiries queue.",
  ].join("\n");
  return { subject, text };
}

export function testDriveNotificationEmail(lead: TestDriveNotice, settings: SiteSettings) {
  return {
    subject: `Test-drive request: ${lead.carSnapshot.title}`,
    text: [
      `A new test-drive request is waiting for confirmation.`,
      "",
      ...carLines(lead.carSnapshot, settings),
      `Requested: ${formatRequestedTime(lead.requestedAt, settings, lead.timezone)} (${lead.timezone})`,
      `Name: ${lead.name}`,
      `Phone: ${lead.phone}`,
      ...(lead.email ? [`Email: ${lead.email}`] : []),
      "",
      "The request is Pending until you confirm it in the admin test-drive queue.",
    ].join("\n"),
  };
}

export function testDriveAcknowledgementEmail(lead: TestDriveNotice, settings: SiteSettings) {
  const dealer = settings.identity.dealershipName;
  return {
    subject: `We received your test-drive request – ${lead.carSnapshot.title}`,
    text: [
      `Hello ${lead.name},`,
      "",
      `Thank you for your interest in the ${lead.carSnapshot.title}.`,
      `You asked for ${formatRequestedTime(lead.requestedAt, settings, lead.timezone)}.`,
      "",
      // FR-TD-005: a request, not a confirmed appointment.
      "This is a request only and is not yet confirmed. Our team will contact you to confirm the appointment.",
      "",
      `– ${dealer}`,
    ].join("\n"),
  };
}

export async function notifyEnquiry(lead: EnquiryNotice, settings: SiteSettings): Promise<void> {
  const to = settings.leads.notificationEmail;
  if (!to) return;
  await sendEmail({
    to,
    ...enquiryNotificationEmail(lead, settings),
    replyTo: lead.email || undefined,
    template: "enquiry-notification",
  });
}

export async function notifyTestDrive(
  lead: TestDriveNotice,
  settings: SiteSettings,
): Promise<void> {
  const to = settings.leads.notificationEmail;
  await Promise.all([
    to &&
      sendEmail({
        to,
        ...testDriveNotificationEmail(lead, settings),
        replyTo: lead.email || undefined,
        template: "test-drive-notification",
      }),
    lead.email &&
      sendEmail({
        to: lead.email,
        ...testDriveAcknowledgementEmail(lead, settings),
        replyTo: settings.contact.email || undefined,
        template: "test-drive-acknowledgement",
      }),
  ]);
}

const STATUS_LINES: Partial<Record<string, (when: string) => string[]>> = {
  Confirmed: (when) => [
    `Your test drive is confirmed for ${when}.`,
    "We look forward to seeing you.",
  ],
  Rejected: (when) => [
    `Unfortunately we can't offer the test drive you asked for on ${when}.`,
    "Please reply or call us to find another time.",
  ],
  Cancelled: (when) => [
    `Your test drive on ${when} has been cancelled.`,
    "Please reply or call us if you'd like to arrange another time.",
  ],
};

/** UC-06 step 5: the customer hears when their request is confirmed, rejected or cancelled. */
export function testDriveStatusEmail(
  lead: TestDriveNotice,
  status: string,
  settings: SiteSettings,
): { subject: string; text: string } | null {
  const lines = STATUS_LINES[status];
  if (!lines) return null;
  const when = formatRequestedTime(lead.requestedAt, settings, lead.timezone);
  const contact = [settings.contact.phone, settings.contact.email].filter(Boolean).join(" · ");
  return {
    subject: `Test drive ${status.toLowerCase()} – ${lead.carSnapshot.title}`,
    text: [
      `Hello ${lead.name},`,
      "",
      ...lines(when),
      "",
      `Vehicle: ${lead.carSnapshot.title}`,
      ...(contact ? [`Contact: ${contact}`] : []),
      "",
      `– ${settings.identity.dealershipName}`,
    ].join("\n"),
  };
}

export async function notifyTestDriveStatus(
  lead: TestDriveNotice,
  status: string,
  settings: SiteSettings,
): Promise<void> {
  const email = testDriveStatusEmail(lead, status, settings);
  if (!email || !lead.email) return;
  await sendEmail({
    to: lead.email,
    ...email,
    replyTo: settings.contact.email || undefined,
    template: `test-drive-${status.toLowerCase()}`,
  });
}
