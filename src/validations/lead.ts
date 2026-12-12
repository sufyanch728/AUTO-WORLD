import { z } from "zod";
import { ENQUIRY_STATUSES, TEST_DRIVE_STATUSES } from "@/config/constants";
import { normalizePhone, objectIdSchema, optionalEmailSchema, phoneSchema } from "./common";

/**
 * Public enquiry and test-drive input (SRS 8.3.2). Phone numbers are normalized with the
 * site's default country, so the schemas are built from the current settings.
 * Slot rules (BR-008), car status (BR-007, BR-009), rate limits and spam checks are
 * applied by services/leads.ts and the public form endpoints.
 */

export const LEAD_LIMITS = {
  name: { min: 2, max: 100 },
  message: { min: 10, max: 2000 },
  adminNote: 1000,
} as const;

export const ENQUIRY_TYPES = ["vehicle", "general"] as const;
export const ENQUIRY_SOURCES = ["vehicle_detail", "contact_page", "chatbot"] as const;
/** Where a test-drive request came from; requests saved before this field existed have none. */
export const TEST_DRIVE_SOURCES = ["website", "chatbot"] as const;
export type TestDriveSource = (typeof TEST_DRIVE_SOURCES)[number];

type LeadContext = { defaultCountry: string; requireConsent: boolean };

const nameSchema = z
  .string({ error: "Enter your name" })
  .trim()
  .min(LEAD_LIMITS.name.min, "Enter your name (at least 2 characters)")
  .max(LEAD_LIMITS.name.max, "Keep your name under 100 characters");

const messageSchema = z
  .string({ error: "Enter a message" })
  .trim()
  .min(LEAD_LIMITS.message.min, "Tell us a little more (at least 10 characters)")
  .max(LEAD_LIMITS.message.max, "Keep your message under 2,000 characters");

/** The consent box must be ticked when the setting requires it. */
const consentSchema = (required: boolean) =>
  required
    ? z.literal(true, { error: "Please accept to continue" })
    : z.boolean().optional().default(false);

/** Optional phone: "" or missing means not given; anything else must be a valid number. */
const optionalPhone = (defaultCountry: string) =>
  z
    .string()
    .trim()
    .max(32, "Enter a valid phone number")
    .optional()
    .transform((value, ctx) => {
      if (!value) return undefined;
      const e164 = normalizePhone(value, defaultCountry);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: "Enter a valid phone number" });
        return z.NEVER;
      }
      return e164;
    });

export function enquiryInputSchema({ defaultCountry, requireConsent }: LeadContext) {
  return z
    .object({
      type: z.enum(ENQUIRY_TYPES),
      carId: objectIdSchema.optional(),
      source: z.enum(["vehicle_detail", "contact_page"]),
      name: nameSchema,
      email: optionalEmailSchema,
      phone: optionalPhone(defaultCountry),
      message: messageSchema,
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
/** Saved enquiries also carry "chatbot", which only the server-side chat assistant sets. */
export type EnquiryInput = Omit<z.output<ReturnType<typeof enquiryInputSchema>>, "source"> & {
  source: (typeof ENQUIRY_SOURCES)[number];
};

export function testDriveInputSchema({ defaultCountry, requireConsent }: LeadContext) {
  return z.object({
    carId: objectIdSchema,
    name: nameSchema,
    phone: z.string({ error: "Enter your phone number" }).pipe(phoneSchema(defaultCountry)), // required for test drives
    email: optionalEmailSchema,
    /** Start of the requested slot as an ISO 8601 instant with offset. */
    requestedAt: z.iso
      .datetime({ offset: true, error: "Choose a date and time" })
      .transform((v) => new Date(v)),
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
