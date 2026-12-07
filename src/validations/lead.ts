import { z } from "zod";
import { ENQUIRY_STATUSES, TEST_DRIVE_STATUSES } from "@/config/constants";
import { objectIdSchema, optionalEmailSchema, phoneSchema, trimmed } from "./common";

/**
 * Public enquiry and test-drive input (SRS 8.3.2). Phone numbers are normalized with the
 * site's default country, so the schemas are built from the current settings.
 * Slot rules (BR-008), car status (BR-007, BR-009), rate limits and spam checks are
 * service-level checks added in Phase 6.
 */

export const LEAD_LIMITS = {
  name: { min: 2, max: 100 },
  message: { min: 10, max: 2000 },
  adminNote: 1000,
} as const;

export const ENQUIRY_TYPES = ["vehicle", "general"] as const;
export const ENQUIRY_SOURCES = ["vehicle_detail", "contact_page"] as const;

type LeadContext = { defaultCountry: string; requireConsent: boolean };

const nameSchema = trimmed(LEAD_LIMITS.name.min, LEAD_LIMITS.name.max);

/** The consent box must be ticked when the setting requires it. */
const consentSchema = (required: boolean) =>
  required
    ? z.literal(true, { error: "Please accept to continue" })
    : z.boolean().optional().default(false);

/** Optional phone: "" or missing means not given. */
const optionalPhone = (defaultCountry: string) =>
  z.union([z.literal("").transform(() => undefined), phoneSchema(defaultCountry)]).optional();

export function enquiryInputSchema({ defaultCountry, requireConsent }: LeadContext) {
  return z
    .object({
      type: z.enum(ENQUIRY_TYPES),
      carId: objectIdSchema.optional(),
      source: z.enum(ENQUIRY_SOURCES),
      name: nameSchema,
      email: optionalEmailSchema,
      phone: optionalPhone(defaultCountry),
      message: trimmed(LEAD_LIMITS.message.min, LEAD_LIMITS.message.max),
      consent: consentSchema(requireConsent),
    })
    .superRefine((e, ctx) => {
      if (!e.email && !e.phone) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: "Enter an email address or a phone number",
        });
      }
      if (e.type === "vehicle" && !e.carId) {
        ctx.addIssue({ code: "custom", path: ["carId"], message: "Choose a vehicle" });
      }
      if (e.type === "general" && e.carId) {
        ctx.addIssue({
          code: "custom",
          path: ["carId"],
          message: "General enquiries are not about one vehicle",
        });
      }
    });
}
export type EnquiryInput = z.output<ReturnType<typeof enquiryInputSchema>>;

export function testDriveInputSchema({ defaultCountry, requireConsent }: LeadContext) {
  return z.object({
    carId: objectIdSchema,
    name: nameSchema,
    phone: phoneSchema(defaultCountry), // required for test drives
    email: optionalEmailSchema,
    /** Start of the requested slot as an ISO 8601 instant with offset. */
    requestedAt: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    consent: consentSchema(requireConsent),
  });
}
export type TestDriveInput = z.output<ReturnType<typeof testDriveInputSchema>>;

export const adminNoteSchema = z.string().trim().max(LEAD_LIMITS.adminNote);

export const enquiryStatusChangeSchema = z.object({
  to: z.enum(ENQUIRY_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const testDriveStatusChangeSchema = z.object({
  to: z.enum(TEST_DRIVE_STATUSES),
  note: z.string().trim().max(500).optional(),
});
