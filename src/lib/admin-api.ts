import "server-only";
import { revalidateTag } from "next/cache";
import type { z } from "zod";
import { CARS_TAG } from "@/services/cars";
import type { ServiceResult } from "@/services/admin-cars";
import type { LeadResult } from "@/services/admin-leads";
import { apiError } from "./api";
import { readJsonBody } from "./request";
import { log } from "./logger";

/** Shared pieces of the admin Route Handlers (SRS 7.3, 7.4). */

/**
 * Field errors keyed by field name. SEO fields keep their nested name ("seo.metaTitle")
 * and settings their full path ("contact.openingHours.2.close").
 */
export function adminFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const [first, second] = issue.path;
    const key =
      first === "settings"
        ? issue.path.slice(1).map(String).join(".") || "form" // settings keep their full path
        : first === "seo" && second
          ? `seo.${String(second)}`
          : String(first ?? "form");
    fields[key] ??= issue.message;
  }
  return fields;
}

/** Reads and validates a JSON body, or returns the 400 response to send. */
export async function parseAdminBody<S extends z.ZodType>(
  request: Request,
  requestId: string,
  schema: S,
  maxBytes = 64 * 1024,
): Promise<{ data: z.output<S> } | { response: Response }> {
  const body = await readJsonBody(request, maxBytes);
  if (!body.ok) {
    return {
      response: apiError(
        requestId,
        "VALIDATION_ERROR",
        body.reason === "too_large"
          ? "The request is too large."
          : "The request could not be read.",
      ),
    };
  }
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) {
    return {
      response: apiError(requestId, "VALIDATION_ERROR", "Please check the highlighted fields.", {
        fields: adminFieldErrors(parsed.error),
      }),
    };
  }
  return { data: parsed.data };
}

/** The error response for a service result that is not ok. */
export function serviceError(
  requestId: string,
  result: Exclude<ServiceResult<unknown>, { kind: "ok" }>,
): Response {
  switch (result.kind) {
    case "not-found":
      return apiError(requestId, "NOT_FOUND", "This listing no longer exists.");
    case "conflict":
      return apiError(requestId, "CONFLICT", result.message, { fields: result.fields });
    case "invalid": {
      const fields = {
        ...result.fields,
        ...(result.issues && { publication: result.issues.map((i) => i.message).join("\n") }),
      };
      return apiError(requestId, "VALIDATION_ERROR", result.message, {
        fields: Object.keys(fields).length ? fields : undefined,
      });
    }
  }
}

/**
 * Public pages read cars through the "cars" cache tag. Admin changes expire it at once,
 * so a car that is sold or unpublished never shows its old state to the next visitor.
 */
export function revalidateCars(): void {
  revalidateTag(CARS_TAG, { expire: 0 });
}

export function logAdminError(scope: string, error: unknown, requestId: string): Response {
  log.error(`admin.${scope}_failed`, { requestId, error });
  return apiError(requestId, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}

/** Error response for an admin lead update (SRS 7.4). */
export function leadError(
  requestId: string,
  result: Exclude<LeadResult<unknown>, { kind: "ok" }>,
  goneMessage: string,
): Response {
  switch (result.kind) {
    case "not-found":
      return apiError(requestId, "NOT_FOUND", goneMessage);
    case "conflict":
      return apiError(requestId, "CONFLICT", result.message);
    case "invalid":
      return apiError(requestId, "VALIDATION_ERROR", result.message, { fields: result.fields });
    case "needs-confirmation":
      return apiError(requestId, "CONFLICT", result.message, {
        fields: { overlap: result.message },
      });
  }
}
