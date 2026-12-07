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

export type SiteSettings = {
  identity: {
    dealershipName: string;
    aboutContent: string;
  };
  /** All contact fields are optional and hidden when empty (8.3.4). */
  contact: {
    phone: string;
    email: string;
    address: string;
    whatsappNumber: string; // international format, e.g. +923001234567
    mapEmbedUrl: string;
    socialLinks: Partial<Record<SocialNetwork, string>>;
  };
  regional: {
    currency: string;
    locale: string;
    defaultCountry: string;
    timezone: string;
    mileageUnit: "km" | "mi";
  };
  inventory: {
    showSoldListings: boolean;
    featuredLimit: number;
  };
  testDrivePolicy: {
    /** 0 = Sunday ... 6 = Saturday */
    workingDays: readonly number[];
    startTime: string;
    endTime: string;
    slotMinutes: number;
    minNoticeHours: number;
    maxAdvanceDays: number;
  };
  leads: {
    requireConsent: boolean;
  };
  hero: {
    headline: string;
    text: string;
    ctaLabel: string;
  };
};

export const SITE_DEFAULTS = {
  identity: {
    dealershipName: "Dealership",
    aboutContent: "",
  },
  contact: {
    phone: "",
    email: "",
    address: "",
    whatsappNumber: "",
    mapEmbedUrl: "",
    socialLinks: {},
  },
  regional: {
    currency: "PKR", // pending confirmation
    locale: "en-PK",
    defaultCountry: "PK",
    timezone: "Asia/Karachi", // pending confirmation
    mileageUnit: "km",
  },
  inventory: {
    showSoldListings: false,
    featuredLimit: 6,
  },
  testDrivePolicy: {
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
  hero: {
    headline: "Drive the future today",
    text: "Explore our curated inventory and book a test drive in minutes.",
    ctaLabel: "Browse cars",
  },
} as const satisfies SiteSettings;
