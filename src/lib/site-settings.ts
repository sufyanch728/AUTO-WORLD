import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/db";
import { SITE_SETTINGS_ID, SiteSettingsModel } from "@/models";
import { resolveSiteSettings, type SiteSettings } from "@/validations/site-settings";
import { log } from "./logger";

export type { SiteSettings };

/** Cache tag to revalidate after settings are saved (Phase 9). */
export const SITE_SETTINGS_TAG = "site-settings";

/**
 * Current site settings with safe defaults for anything missing (SRS 5.12, FR-SET-005).
 * Cached so public pages stay prerendered; saving settings revalidates SITE_SETTINGS_TAG.
 *
 * - No MONGODB_URI (CI builds, first local run): defaults.
 * - Database unreachable: defaults, cached only briefly so the next request retries.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SITE_SETTINGS_TAG);

  if (!isDatabaseConfigured()) {
    cacheLife("max");
    return resolveSiteSettings(undefined);
  }

  try {
    await connectToDatabase();
    const doc = await SiteSettingsModel.findById(SITE_SETTINGS_ID).lean();
    cacheLife("max");
    return resolveSiteSettings(doc);
  } catch (error) {
    log.error("site_settings.fallback_to_defaults", { error });
    cacheLife("minutes");
    return resolveSiteSettings(undefined);
  }
}
