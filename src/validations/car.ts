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

/** A status change requested by an administrator (FR-ADM-005, FR-ADM-014). */
export const carStatusChangeSchema = z.object({
  to: z.enum(CAR_STATUSES),
  note: z.string().trim().max(CAR_LIMITS.noteLength).optional(),
  expectedVersion: z.number().int().min(0),
});

export const carIdSchema = objectIdSchema;

export type PublicationIssue = { field: string; message: string };

/** Fields a listing needs before it can be Available, Reserved or Sold (SRS 8.3.1, BR-003). */
type PublishableFields = Partial<
  Pick<
    CarInput,
    | "brand"
    | "model"
    | "year"
    | "condition"
    | "price"
    | "mileage"
    | "fuelType"
    | "transmission"
    | "description"
  >
> & {
  images?: ReadonlyArray<{ url?: string; publicId?: string; isPrimary?: boolean }>;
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
