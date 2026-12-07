import { Schema, model, models, type Model } from "mongoose";

/**
 * Site settings, a single document with _id "site" (SRS 8.3.4).
 * The shape and defaults are owned by the Zod schema in validations/site-settings.ts:
 * every write is validated there first and every read is resolved through it, so the
 * groups are stored as plain objects here instead of repeating the field rules.
 */

export const SITE_SETTINGS_ID = "site";

type SiteSettingsDoc = {
  _id: string;
  identity?: unknown;
  contact?: unknown;
  regional?: unknown;
  inventory?: unknown;
  testDrivePolicy?: unknown;
  leads?: unknown;
  content?: unknown;
  updatedBy?: unknown;
};

const group = { type: Schema.Types.Mixed, default: undefined };

const siteSettingsSchema = new Schema<SiteSettingsDoc>(
  {
    _id: { type: String, default: SITE_SETTINGS_ID },
    identity: group,
    contact: group,
    regional: group,
    inventory: group,
    testDrivePolicy: group,
    leads: group,
    content: group,
    updatedBy: { type: Schema.Types.ObjectId, ref: "AdminUser", default: null },
  },
  { collection: "siteSettings", timestamps: true, minimize: false, optimisticConcurrency: true },
);

export const SiteSettingsModel: Model<SiteSettingsDoc> =
  (models.SiteSettings as Model<SiteSettingsDoc> | undefined) ??
  model<SiteSettingsDoc>("SiteSettings", siteSettingsSchema);
