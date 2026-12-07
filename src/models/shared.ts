import { Schema } from "mongoose";

/**
 * StatusChange (SRS 8.3.1), embedded in cars, enquiries and test-drive requests.
 * changedBy is null for system changes.
 */
export function statusChangeSchema<S extends string>(statuses: readonly S[]) {
  return new Schema(
    {
      from: { type: String, enum: [...statuses, null], default: null },
      to: { type: String, enum: statuses, required: true },
      changedBy: { type: Schema.Types.ObjectId, ref: "AdminUser", default: null },
      changedAt: { type: Date, required: true, default: () => new Date() },
      note: { type: String, trim: true, maxlength: 500 },
    },
    { _id: false },
  );
}

/** Vehicle details copied onto a lead so it stays readable after the car is archived (8.5). */
export const carSnapshotSchema = new Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true },
    price: { type: Number, min: 0 },
  },
  { _id: false },
);
