import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Administrator account (SRS 8.3.3). passwordHash is excluded from queries by default
 * and from JSON output, so it is never returned by an API.
 */
const adminUserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["Admin"], default: "Admin", required: true },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    /** Changing the password ends every session issued before it (FR-AUTH-010). */
    passwordChangedAt: { type: Date },
  },
  {
    collection: "adminUsers",
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.passwordHash;
        return ret;
      },
    },
  },
);

adminUserSchema.index({ email: 1 }, { unique: true });

export type AdminUserDoc = InferSchemaType<typeof adminUserSchema>;

export const AdminUser: Model<AdminUserDoc> =
  (models.AdminUser as Model<AdminUserDoc> | undefined) ?? model("AdminUser", adminUserSchema);
