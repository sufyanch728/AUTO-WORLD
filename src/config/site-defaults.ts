/**
 * Safe defaults for site settings (SRS v1.1, section 8.3.4, FR-SET-005).
 * Values marked "pending confirmation" in SRS 17.2 must be confirmed before launch.
 */
export const SITE_DEFAULTS = {
  identity: {
    dealershipName: "Dealership",
    aboutContent: "",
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
  hero: {
    headline: "Drive the future today",
    text: "Explore our curated inventory and book a test drive in minutes.",
    ctaLabel: "Browse cars",
  },
} as const;
