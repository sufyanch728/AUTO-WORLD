import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { ENQUIRY_STATUSES } from "@/config/constants";
import { ENQUIRY_SOURCES, ENQUIRY_TYPES, LEAD_LIMITS } from "@/validations/lead";
import {
  carSnapshotSchema,
  indexSubmissionKey,
  statusChangeSchema,
  submissionKeyFields,
} from "./shared";

/** Sales lead or contact message (SRS 8.2, 8.3.2). carId is optional for general enquiries. */
const enquirySchema = new Schema(
  {
    type: { type: String, enum: ENQUIRY_TYPES, required: true },
    carId: { type: Schema.Types.ObjectId, ref: "Car" },
    carSnapshot: { type: carSnapshotSchema, default: undefined },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: LEAD_LIMITS.name.min,
      maxlength: LEAD_LIMITS.name.max,
    },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, match: /^\+[1-9]\d{6,14}$/ }, // E.164
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: LEAD_LIMITS.message.min,
      maxlength: LEAD_LIMITS.message.max,
    },
    source: { type: String, enum: ENQUIRY_SOURCES, required: true },
    consentAt: { type: Date },
    status: { type: String, enum: ENQUIRY_STATUSES, default: "New", required: true },
    adminNote: { type: String, trim: true, maxlength: LEAD_LIMITS.adminNote },
    statusHistory: { type: [statusChangeSchema(ENQUIRY_STATUSES)], default: [] },
    ...submissionKeyFields,
  },
  { collection: "enquiries", timestamps: true },
);

enquirySchema.pre("validate", function () {
  if (!this.email && !this.phone) {
    this.invalidate("email", "An email address or a phone number is required");
  }
  if (this.type === "vehicle" && (!this.carId || !this.carSnapshot)) {
    this.invalidate("carId", "A vehicle enquiry needs a car and its snapshot");
  }
});

enquirySchema.index({ status: 1, createdAt: -1 });
enquirySchema.index({ carId: 1 }, { sparse: true }); // BR-011 linked-lead check
indexSubmissionKey(enquirySchema);

export type EnquiryDoc = InferSchemaType<typeof enquirySchema>;

export const Enquiry: Model<EnquiryDoc> =
  (models.Enquiry as Model<EnquiryDoc> | undefined) ?? model("Enquiry", enquirySchema);
