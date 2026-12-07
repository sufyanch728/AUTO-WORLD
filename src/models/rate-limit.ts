import { Schema, model, models, type Model } from "mongoose";

/**
 * Fixed-window request counters for the MongoDB rate-limit store (BR-015, NFR-SCALE-001).
 * Shared by every server instance; MongoDB's TTL monitor removes expired windows.
 */
const rateLimitSchema = new Schema(
  {
    _id: { type: String, required: true }, // "<scope>:<hashed client>:<window start>"
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: "rateLimits", versionKey: false },
);

rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitDoc = { _id: string; count: number; expiresAt: Date };

export const RateLimitCounter: Model<RateLimitDoc> =
  (models.RateLimitCounter as Model<RateLimitDoc> | undefined) ??
  model<RateLimitDoc>("RateLimitCounter", rateLimitSchema);
