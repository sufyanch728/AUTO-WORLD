/**
 * Safe defaults for site settings (SRS v1.1, section 8.3.4, FR-SET-005).
 * Values marked "pending confirmation" in SRS 17.2 must be confirmed before launch.
 */

export const SOCIAL_NETWORKS = [
  "facebook",
  "instagram",
  "youtube",
  "tiktok",
  "x",
  "linkedin",
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export const SOCIAL_LABELS: Record<SocialNetwork, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  x: "X",
  linkedin: "LinkedIn",
};

/**
 * The settings shape is defined by the Zod schema in validations/site-settings.ts;
 * the values below are the defaults it falls back to.
 */
export const SITE_DEFAULTS = {
  identity: {
    dealershipName: "Dealership",
  },
  regional: {
    currency: "PKR", // pending confirmation
    locale: "en-PK",
    defaultCountry: "PK",
    timezone: "Asia/Karachi", // pending confirmation
    mileageUnit: "km" as "km" | "mi",
  },
  inventory: {
    showSoldListings: false,
    featuredLimit: 6,
  },
  testDrivePolicy: {
    // 0 = Sunday ... 6 = Saturday
    workingDays: [1, 2, 3, 4, 5, 6],
    startTime: "10:00",
    endTime: "18:00",
    slotMinutes: 60,
    minNoticeHours: 24,
    maxAdvanceDays: 30,
  },
  leads: {
    requireConsent: false,
  },
  content: {
    hero: {
      headline: "Drive the future today",
      text: "Explore our curated inventory and book a test drive in minutes.",
      ctaLabel: "Browse cars",
    },
  },
} as const;
