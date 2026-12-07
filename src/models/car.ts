import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  BODY_TYPES,
  CAR_STATUSES,
  CONDITIONS,
  DRIVETRAINS,
  FUEL_TYPES,
  TRANSMISSIONS,
  UPLOAD_LIMITS,
} from "@/config/constants";
import { CAR_LIMITS, maxModelYear } from "@/validations/car";
import { statusChangeSchema } from "./shared";

/**
 * Vehicle listing (SRS 8.2, 8.3.1). Draft listings may leave publication fields empty,
 * so only the title is required here; publication checks live in validations/car.ts.
 * Zod validates every admin write first; these rules are the database's last line.
 */

const integer = { validator: Number.isInteger, message: "{PATH} must be a whole number" };
const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const carImageSchema = new Schema(
  {
    publicId: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    width: { type: Number, min: 1 },
    height: { type: Number, min: 1 },
    format: { type: String, trim: true, lowercase: true },
    alt: { type: String, trim: true, maxlength: CAR_LIMITS.imageAlt, default: "" },
    order: { type: Number, default: 0, validate: integer },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false },
);

const carSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true, lowercase: true },
    // Left unset (not []) until the first rename so the sparse unique index skips it.
    previousSlugs: { type: [String], default: undefined },
    stockNumber: { type: String, trim: true, set: emptyToUndefined },

    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    brand: { type: String, trim: true, maxlength: 60 },
    model: { type: String, trim: true, maxlength: 60 },
    year: {
      type: Number,
      min: CAR_LIMITS.minYear,
      validate: [
        integer,
        { validator: (y: number) => y <= maxModelYear(), message: "Year is too far in the future" },
      ],
    },
    condition: { type: String, enum: CONDITIONS },
    price: { type: Number, min: 0, validate: integer }, // BR-004, whole units of the site currency
    mileage: { type: Number, min: 0, validate: integer },
    fuelType: { type: String, enum: FUEL_TYPES },
    transmission: { type: String, enum: TRANSMISSIONS },
    bodyType: { type: String, enum: BODY_TYPES },
    engineCapacityCc: {
      type: Number,
      min: CAR_LIMITS.engineCapacityCc.min,
      max: CAR_LIMITS.engineCapacityCc.max,
      validate: integer,
    },
    engine: { type: String, trim: true, maxlength: 80 },
    drivetrain: { type: String, enum: DRIVETRAINS },
    exteriorColour: { type: String, trim: true, maxlength: 40 },
    seats: {
      type: Number,
      min: CAR_LIMITS.seats.min,
      max: CAR_LIMITS.seats.max,
      validate: integer,
    },
    description: { type: String, trim: true, maxlength: CAR_LIMITS.description },
    features: {
      type: [{ type: String, trim: true, maxlength: CAR_LIMITS.features.maxLength }],
      default: [],
      validate: {
        validator: (v: string[]) => v.length <= CAR_LIMITS.features.maxItems,
        message: `At most ${CAR_LIMITS.features.maxItems} features`,
      },
    },
    images: {
      type: [carImageSchema],
      default: [],
      validate: [
        {
          validator: (v: unknown[]) => v.length <= UPLOAD_LIMITS.maxImagesPerCar,
          message: `At most ${UPLOAD_LIMITS.maxImagesPerCar} images`,
        },
        {
          validator: (v: Array<{ isPrimary?: boolean }>) =>
            v.length === 0 || v.filter((i) => i.isPrimary).length === 1,
          message: "Exactly one image must be the primary image",
        },
      ],
    },

    status: { type: String, enum: CAR_STATUSES, default: "Draft", required: true },
    featured: { type: Boolean, default: false },
    featuredOrder: { type: Number, min: 0, validate: integer },
    seo: {
      type: new Schema(
        {
          metaTitle: { type: String, trim: true, maxlength: CAR_LIMITS.seo.metaTitle },
          metaDescription: { type: String, trim: true, maxlength: CAR_LIMITS.seo.metaDescription },
        },
        { _id: false },
      ),
      default: undefined,
    },
    publishedAt: { type: Date }, // set on first publish; "newest" sort
    statusHistory: { type: [statusChangeSchema(CAR_STATUSES)], default: [] },
  },
  {
    collection: "cars",
    timestamps: true,
    // Saving a stale copy fails with a VersionError, surfaced as a conflict (FR-ADM-014).
    optimisticConcurrency: true,
  },
);

// SRS 8.6 indexes.
carSchema.index({ slug: 1 }, { unique: true });
carSchema.index({ previousSlugs: 1 }, { unique: true, sparse: true });
carSchema.index({ stockNumber: 1 }, { unique: true, sparse: true });
carSchema.index({ status: 1, publishedAt: -1 });
carSchema.index({ status: 1, featured: 1, featuredOrder: 1 });
carSchema.index({ status: 1, brand: 1 });
carSchema.index({ status: 1, price: 1 });
carSchema.index({ status: 1, year: -1 });
carSchema.index(
  { title: "text", brand: "text", model: "text" },
  {
    name: "car_text_search",
    weights: { title: 3, brand: 2, model: 2 },
    default_language: "none", // no stemming of brand and model names
  },
);

export type CarDoc = InferSchemaType<typeof carSchema>;
export type CarDocument = HydratedDocument<CarDoc>;

export const Car: Model<CarDoc> =
  (models.Car as Model<CarDoc> | undefined) ?? model("Car", carSchema);
