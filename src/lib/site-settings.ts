import "server-only";
import { SITE_DEFAULTS, type SiteSettings } from "@/config/site-defaults";

/**
 * Current site settings (SRS 5.12, 8.3.4).
 * Until the settings collection exists (Phase 3) this returns the defaults.
 * It is async already so callers do not change when it starts reading MongoDB.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  return SITE_DEFAULTS;
}
