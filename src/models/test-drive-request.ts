import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { TEST_DRIVE_STATUSES } from "@/config/constants";
import { LEAD_LIMITS, TEST_DRIVE_SOURCES } from "@/validations/lead";
import {
  carSnapshotSchema,
  indexSubmissionKey,
  statusChangeSchema,
  submissionKeyFields,
} from "./shared";

/** Test-drive request (SRS 8.2, 8.3.2). Pending until an administrator confirms it (BR-006). */
const testDriveRequestSchema = new Schema(
  {
    carId: { type: Schema.Types.ObjectId, ref: "Car", required: true },
    carSnapshot: { type: carSnapshotSchema, required: true },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: LEAD_LIMITS.name.min,
      maxlength: LEAD_LIMITS.name.max,
    },
    phone: { type: String, required: true, trim: true, match: /^\+[1-9]\d{6,14}$/ }, // E.164
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    requestedAt: { type: Date, required: true }, // slot start, UTC
    timezone: { type: String, required: true }, // IANA business timezone used for validation
    consentAt: { type: Date },
    source: { type: String, enum: TEST_DRIVE_SOURCES },
    status: { type: String, enum: TEST_DRIVE_STATUSES, default: "Pending", required: true },
    adminNote: { type: String, trim: true, maxlength: LEAD_LIMITS.adminNote },
    statusHistory: { type: [statusChangeSchema(TEST_DRIVE_STATUSES)], default: [] },
    ...submissionKeyFields,
  },
  { collection: "testDriveRequests", timestamps: true },
);

testDriveRequestSchema.index({ status: 1, requestedAt: 1 });
testDriveRequestSchema.index({ carId: 1, status: 1, requestedAt: 1 }); // overlap warning, BR-011
indexSubmissionKey(testDriveRequestSchema);

export type TestDriveRequestDoc = InferSchemaType<typeof testDriveRequestSchema>;

export const TestDriveRequest: Model<TestDriveRequestDoc> =
  (models.TestDriveRequest as Model<TestDriveRequestDoc> | undefined) ??
  model("TestDriveRequest", testDriveRequestSchema);
