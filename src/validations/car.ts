import { z } from "zod";
import {
  BODY_TYPES,
  CAR_STATUSES,
  CONDITIONS,
  DRIVETRAINS,
  FUEL_TYPES,
  TRANSMISSIONS,
  UPLOAD_LIMITS,
  type CarStatus,
} from "@/config/constants";
import { isValidSlug } from "@/lib/slug";
import { httpsUrlSchema, objectIdSchema, trimmed } from "./common";

/** Vehicle field rules (SRS 8.3.1). */

export const CAR_LIMITS = {
  minYear: 1900,
  features: { maxItems: 50, maxLength: 60 },
  description: 5000,
  engineCapacityCc: { min: 1, max: 10_000 },
  seats: { min: 1, max: 15 },
  seo: { metaTitle: 70, metaDescription: 160 },
  imageAlt: 150,
  noteLength: 500,
} as const;

/** Latest allowed model year: the current year + 1. */
export const maxModelYear = (now = new Date()) => now.getFullYear() + 1;

const nonNegativeInt = z.number().int().min(0);

export const carImageSchema = z.object({
  publicId: trimmed(1, 255),
  url: httpsUrlSchema,
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  format: z.string().trim().toLowerCase().max(10).optional(),
  alt: z.string().trim().max(CAR_LIMITS.imageAlt).default(""),
  order: z.number().int().min(0).default(0),
  isPrimary: z.boolean().default(false),
});
export type CarImageInput = z.input<typeof carImageSchema>;

const imagesSchema = z
  .array(carImageSchema)
  .max(UPLOAD_LIMITS.maxImagesPerCar, `At most ${UPLOAD_LIMITS.maxImagesPerCar} images`)
  .superRefine((images, ctx) => {
    if (images.length === 0) return;
    const primaries = images.filter((i) => i.isPrimary).length;
    if (primaries !== 1) {
      ctx.addIssue({ code: "custom", message: "Exactly one image must be the primary image" });
    }
    if (new Set(images.map((i) => i.publicId)).size !== images.length) {
      ctx.addIssue({ code: "custom", message: "The same image appears twice" });
    }
  });

const featuresSchema = z
  .array(trimmed(1, CAR_LIMITS.features.maxLength))
  .max(CAR_LIMITS.features.maxItems, `At most ${CAR_LIMITS.features.maxItems} features`)
  .transform((items) => [...new Map(items.map((f) => [f.toLowerCase(), f])).values()]);

/**
 * Admin create/edit input. A listing may be saved as a Draft with only a title;
 * publication requirements are checked separately by getPublicationIssues (BR-003).
 */
export const carInputSchema = z
  .object({
    title: trimmed(3, 120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .refine(isValidSlug, "Use lowercase letters, numbers and hyphens")
      .optional(),
    stockNumber: z.string().trim().max(40).optional(),
    brand: trimmed(1, 60).optional(),
    model: trimmed(1, 60).optional(),
    year: z
      .number()
      .int()
      .min(CAR_LIMITS.minYear)
      .refine((y) => y <= maxModelYear(), { message: "Year is too far in the future" })
      .optional(),
    condition: z.enum(CONDITIONS).optional(),
    price: nonNegativeInt.optional(), // BR-004
    mileage: nonNegativeInt.optional(),
    fuelType: z.enum(FUEL_TYPES).optional(),
    transmission: z.enum(TRANSMISSIONS).optional(),
    bodyType: z.enum(BODY_TYPES).optional(),
    engineCapacityCc: z
      .number()
      .int()
      .min(CAR_LIMITS.engineCapacityCc.min)
      .max(CAR_LIMITS.engineCapacityCc.max)
      .optional(),
    engine: z.string().trim().max(80).optional(),
    drivetrain: z.enum(DRIVETRAINS).optional(),
    exteriorColour: z.string().trim().max(40).optional(),
    seats: z.number().int().min(CAR_LIMITS.seats.min).max(CAR_LIMITS.seats.max).optional(),
    description: z.string().trim().max(CAR_LIMITS.description).optional(),
    features: featuresSchema.default([]),
    images: imagesSchema.default([]),
    featured: z.boolean().default(false),
    featuredOrder: z.number().int().min(0).max(999).optional(),
    seo: z
      .object({
        metaTitle: z.string().trim().max(CAR_LIMITS.seo.metaTitle).optional(),
        metaDescription: z.string().trim().max(CAR_LIMITS.seo.metaDescription).optional(),
      })
      .optional(),
  })
  .superRefine((car, ctx) => {
    if (car.fuelType === "Electric" && car.engineCapacityCc !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["engineCapacityCc"],
        message: "Engine capacity does not apply to electric vehicles",
      });
    }
  });

export type CarInput = z.output<typeof carInputSchema>;

/** The updatedAt value the administrator last read; a stale value is a conflict (FR-ADM-014). */
const expectedUpdatedAt = z.iso.datetime({
  offset: true,
  message: "Reload the listing and try again",
});

/** A status change requested by an administrator (FR-ADM-005, FR-ADM-014). */
export const carStatusChangeSchema = z.object({
  to: z.enum(CAR_STATUSES),
  note: z.string().trim().max(CAR_LIMITS.noteLength).optional(),
  expectedUpdatedAt,
});
export type CarStatusChange = z.output<typeof carStatusChangeSchema>;

/**
 * Admin form input (FR-ADM-003, 004). The form sends every field; null or "" clears an
 * optional field. Images are references only: their URL, size and format come from
 * the stored listing or from Cloudinary, never from the browser (BR-016).
 */
const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`);
const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const clearable = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToNull, schema.nullable().optional());

export const carImageRefSchema = z.object({
  publicId: trimmed(1, 255),
  alt: text(CAR_LIMITS.imageAlt).default(""),
  isPrimary: z.boolean().default(false),
});
export type CarImageRef = z.output<typeof carImageRefSchema>;

export const adminCarSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Enter a title of at least 3 characters")
      .max(120, "Use at most 120 characters"),
    slug: clearable(
      z
        .string()
        .trim()
        .toLowerCase()
        .refine(isValidSlug, "Use lowercase letters, numbers and hyphens (max 100)"),
    ),
    stockNumber: clearable(text(40)),
    brand: clearable(text(60)),
    model: clearable(text(60)),
    year: clearable(
      z
        .number("Enter a year")
        .int("Enter a whole year")
        .min(CAR_LIMITS.minYear, `Year must be ${CAR_LIMITS.minYear} or later`)
        .refine((y) => y <= maxModelYear(), { message: "Year is too far in the future" }),
    ),
    condition: clearable(z.enum(CONDITIONS)),
    price: clearable(
      z.number("Enter a price").int("Enter a whole amount").min(0, "Price cannot be negative"),
    ),
    mileage: clearable(
      z.number("Enter the mileage").int("Enter a whole number").min(0, "Cannot be negative"),
    ),
    fuelType: clearable(z.enum(FUEL_TYPES)),
    transmission: clearable(z.enum(TRANSMISSIONS)),
    bodyType: clearable(z.enum(BODY_TYPES)),
    engineCapacityCc: clearable(
      z
        .number("Enter the capacity in cc")
        .int("Enter a whole number")
        .min(CAR_LIMITS.engineCapacityCc.min, "Must be at least 1 cc")
        .max(CAR_LIMITS.engineCapacityCc.max, "Must be 10,000 cc or less"),
    ),
    engine: clearable(text(80)),
    drivetrain: clearable(z.enum(DRIVETRAINS)),
    exteriorColour: clearable(text(40)),
    seats: clearable(
      z
        .number("Enter the number of seats")
        .int()
        .min(CAR_LIMITS.seats.min, "At least 1 seat")
        .max(CAR_LIMITS.seats.max, "At most 15 seats"),
    ),
    description: clearable(text(CAR_LIMITS.description)),
    features: featuresSchema.default([]),
    images: z
      .array(carImageRefSchema)
      .max(UPLOAD_LIMITS.maxImagesPerCar, `At most ${UPLOAD_LIMITS.maxImagesPerCar} images`)
      .refine((images) => new Set(images.map((i) => i.publicId)).size === images.length, {
        message: "The same image appears twice",
      })
      .default([]),
    featured: z.boolean().default(false),
    featuredOrder: clearable(z.number().int().min(0).max(999, "Use 0 to 999")),
    seo: z
      .object({
        metaTitle: clearable(text(CAR_LIMITS.seo.metaTitle)),
        metaDescription: clearable(text(CAR_LIMITS.seo.metaDescription)),
      })
      .default({}),
  })
  .superRefine((car, ctx) => {
    if (car.fuelType === "Electric" && car.engineCapacityCc != null) {
      ctx.addIssue({
        code: "custom",
        path: ["engineCapacityCc"],
        message: "Engine capacity does not apply to electric vehicles",
      });
    }
  });
export type AdminCarInput = z.output<typeof adminCarSchema>;

export const adminCarUpdateSchema = z.intersection(adminCarSchema, z.object({ expectedUpdatedAt }));
export type AdminCarUpdate = z.output<typeof adminCarUpdateSchema>;

/** Admin vehicle list (FR-ADM-013): search by title or stock number, filter by status. */
export const adminCarListQuerySchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: z
    .enum(["all", ...CAR_STATUSES])
    .catch("all")
    .default("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type AdminCarListQuery = z.output<typeof adminCarListQuerySchema>;

export const carIdSchema = objectIdSchema;

export type PublicationIssue = { field: string; message: string };

/** Fields a listing needs before it can be Available, Reserved or Sold (SRS 8.3.1, BR-003). */
type Text = string | null;
type Num = number | null;
type PublishableFields = {
  brand?: Text;
  model?: Text;
  year?: Num;
  condition?: Text;
  price?: Num;
  mileage?: Num;
  fuelType?: Text;
  transmission?: Text;
  description?: Text;
  images?: ReadonlyArray<{ url?: string; publicId?: string; isPrimary?: boolean | null }>;
};

export function getPublicationIssues(car: PublishableFields): PublicationIssue[] {
  const issues: PublicationIssue[] = [];
  const missing = (field: string, label: string) =>
    issues.push({ field, message: `${label} is required to publish` });

  if (!car.brand?.trim()) missing("brand", "Brand");
  if (!car.model?.trim()) missing("model", "Model");
  if (car.year === undefined || car.year === null) missing("year", "Year");
  if (!car.condition) missing("condition", "Condition");
  if (car.price === undefined || car.price === null) missing("price", "Price");
  if (car.condition === "Used" && (car.mileage === undefined || car.mileage === null)) {
    missing("mileage", "Mileage for a used vehicle");
  }
  if (!car.fuelType) missing("fuelType", "Fuel type");
  if (!car.transmission) missing("transmission", "Transmission");
  if (!car.description?.trim()) missing("description", "Description");

  const images = car.images ?? [];
  if (images.length === 0) {
    missing("images", "At least one image");
  } else if (images.filter((i) => i.isPrimary && i.url && i.publicId).length !== 1) {
    issues.push({ field: "images", message: "Exactly one valid primary image is required" });
  }
  return issues;
}

/** Statuses that make a listing visible to the public, which require the publication checks. */
export function requiresPublicationChecks(status: CarStatus): boolean {
  return status === "Available" || status === "Reserved" || status === "Sold";
}
