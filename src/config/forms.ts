/** Shared by public forms and their endpoints (FR-ENQ-008). */
export const SPAM_FIELDS = {
  /** Hidden from people; bots that fill every field reveal themselves. */
  honeypot: "website",
  /** Epoch milliseconds when the form was first shown. */
  startedAt: "startedAt",
  turnstile: "turnstileToken",
} as const;

/** People take longer than this to fill in a form. */
export const MIN_COMPLETION_MS = 3000;

export const LEAD_ENDPOINTS = {
  enquiries: "/api/enquiries",
  testDrives: "/api/test-drives",
  slots: "/api/test-drives/slots",
} as const;
