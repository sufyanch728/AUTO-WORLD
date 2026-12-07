import "server-only";
import { after } from "next/server";
import type { z } from "zod";
import { RATE_LIMITS } from "@/config/constants";
import { SPAM_FIELDS } from "@/config/forms";
import type { LeadResult } from "@/services/leads";
import type { ApiErrorCode } from "@/types/api";
import type { SiteSettings } from "@/validations/site-settings";
import { apiError, apiOk, getRequestId } from "./api";
import { connectToDatabase, isDatabaseConfigured } from "./db";
import { rateLimit } from "./rate-limit";
import { clientIp, isSameOrigin, readJsonBody } from "./request";
import { getSiteSettings } from "./site-settings";
import { checkSpamSignals, verifyTurnstile } from "./spam";

/**
 * The shared pipeline for public form endpoints (FR-ENQ-003, 008 to 010, FR-TD-009):
 * origin check, size-limited JSON, spam signals, optional CAPTCHA, validation, rate limit
 * (BR-015), then the save. Notifications run after the response (BR-010).
 */

/** First message per top-level field, for the SRS 7.4 `fields` object. */
export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fields[key] ??= issue.message;
  }
  return fields;
}

type Options<Input> = {
  /** Rate-limit scope and log label, e.g. "enquiry". */
  scope: string;
  schema: (settings: SiteSettings) => z.ZodType<Input>;
  submit: (input: Input, settings: SiteSettings, now: Date) => Promise<LeadResult>;
  notify: (
    input: Input,
    result: LeadResult & { kind: "created" },
    settings: SiteSettings,
  ) => Promise<void>;
  /** Status reported back to the visitor, e.g. "New" or "Pending". */
  initialStatus: string;
};

const fakeId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

export async function handlePublicSubmission<Input>(request: Request, options: Options<Input>) {
  const requestId = getRequestId(request);
  const fail = (
    code: ApiErrorCode,
    message: string,
    extra?: { fields?: Record<string, string>; headers?: HeadersInit },
  ) => apiError(requestId, code, message, extra);

  if (!isSameOrigin(request)) return fail("FORBIDDEN", "This request is not allowed.");
  if (!isDatabaseConfigured()) {
    return fail(
      "INTERNAL_ERROR",
      "Sending is unavailable right now. Please call or email us instead.",
    );
  }

  const body = await readJsonBody(request);
  if (!body.ok || typeof body.data !== "object" || body.data === null || Array.isArray(body.data)) {
    return fail(
      "VALIDATION_ERROR",
      body.ok || body.reason === "invalid"
        ? "The form could not be read."
        : "The form is too large.",
    );
  }
  const data = body.data as Record<string, unknown>;
  const now = new Date();
  const ip = clientIp(request);

  const spam = checkSpamSignals(data, now.getTime());
  if (spam === "honeypot") {
    // Looks like success so automated senders learn nothing; nothing is saved (AC-006).
    console.info(`[${options.scope}] honeypot submission dropped`, { requestId });
    return apiOk(requestId, { id: fakeId(), status: options.initialStatus }, { status: 201 });
  }
  if (spam === "too_fast") {
    return fail("VALIDATION_ERROR", "That was quick! Please check your details, then send again.");
  }
  if (!(await verifyTurnstile(data[SPAM_FIELDS.turnstile], ip))) {
    return fail("VALIDATION_ERROR", "Please complete the verification and try again.", {
      fields: { [SPAM_FIELDS.turnstile]: "Please complete the verification" },
    });
  }

  const settings = await getSiteSettings();
  const parsed = options.schema(settings).safeParse(data);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", {
      fields: zodFieldErrors(parsed.error),
    });
  }

  const limit = await rateLimit(`form:${options.scope}`, ip, RATE_LIMITS.publicForm);
  if (!limit.ok) {
    console.warn(`[${options.scope}] rate limited`, { requestId });
    return fail("RATE_LIMITED", "Too many submissions. Please wait a few minutes and try again.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }

  try {
    await connectToDatabase();
    const result = await options.submit(parsed.data, settings, now);
    if (result.kind === "rejected") {
      return fail("VALIDATION_ERROR", result.message, {
        fields: { [result.field]: result.message },
      });
    }
    if (!result.duplicate) {
      after(() =>
        options.notify(parsed.data, result, settings).catch((error: unknown) => {
          console.error(`[${options.scope}] notification failed:`, (error as Error).message);
        }),
      );
    }
    console.info(`[${options.scope}] ${result.duplicate ? "duplicate" : "created"}`, { requestId });
    return apiOk(requestId, { id: result.id, status: options.initialStatus }, { status: 201 });
  } catch (error) {
    console.error(`[${options.scope}] save failed:`, (error as Error).message, { requestId });
    return fail("INTERNAL_ERROR", "Something went wrong while sending. Please try again.");
  }
}
