/**
 * Fixed limits and enumerations from SRS v1.1.
 * Values an administrator can change live in site settings (see site-defaults.ts).
 */

export const PAGINATION = { defaultPageSize: 12, maxPageSize: 48 } as const; // FR-CAT-001

export const COMPARE_MAX = 3; // BR-005

export const RATE_LIMITS = {
  // BR-015
  publicForm: { limit: 5, windowSeconds: 10 * 60 },
  failedSignIn: { limit: 5, windowSeconds: 15 * 60 }, // per IP and email
  failedSignInPerIp: { limit: 20, windowSeconds: 15 * 60 }, // stops spraying many emails
  passwordChange: { limit: 5, windowSeconds: 15 * 60 }, // failed current-password checks
  chatBurst: { limit: 20, windowSeconds: 10 * 60 }, // chat assistant messages per visitor
  chatDaily: { limit: 150, windowSeconds: 24 * 60 * 60 },
} as const;

export const UPLOAD_LIMITS = {
  // BR-016
  allowedFormats: ["jpg", "jpeg", "png", "webp", "avif"],
  maxBytes: 10 * 1024 * 1024,
  maxImagesPerCar: 20,
} as const;

/** Hero background video: short, muted, looping clips (FR-HOME-003). */
export const VIDEO_UPLOAD_LIMITS = {
  allowedFormats: ["mp4", "webm"],
  maxBytes: 50 * 1024 * 1024,
} as const;

export type UploadKind = "image" | "video";

export const DUPLICATE_SUBMISSION_WINDOW_SECONDS = 120; // FR-ENQ-009

export const PASSWORD_MIN_LENGTH = 12; // FR-AUTH-003

export const CAR_STATUSES = ["Draft", "Available", "Reserved", "Sold", "Archived"] as const;
export type CarStatus = (typeof CAR_STATUSES)[number];

export const ENQUIRY_STATUSES = ["New", "Contacted", "Closed", "Spam"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const TEST_DRIVE_STATUSES = [
  "Pending",
  "Confirmed",
  "Rejected",
  "Cancelled",
  "Completed",
] as const;
export type TestDriveStatus = (typeof TEST_DRIVE_STATUSES)[number];

export const CONDITIONS = ["New", "Used"] as const;
export const FUEL_TYPES = [
  "Petrol",
  "Diesel",
  "Hybrid",
  "Plug-in Hybrid",
  "Electric",
  "CNG/LPG",
  "Other",
] as const;
export const TRANSMISSIONS = ["Automatic", "Manual", "Other"] as const;
export const BODY_TYPES = [
  "Sedan",
  "Hatchback",
  "SUV",
  "Crossover",
  "Pickup",
  "Van",
  "Coupe",
  "Convertible",
  "Wagon",
  "Other",
] as const;
export const DRIVETRAINS = ["FWD", "RWD", "AWD", "4WD"] as const;

/** Allowed status transitions (SRS 8.4, BR-017). */
export const CAR_TRANSITIONS: Record<CarStatus, readonly CarStatus[]> = {
  Draft: ["Available", "Reserved", "Sold", "Archived"],
  Available: ["Reserved", "Sold", "Archived"],
  Reserved: ["Available", "Sold", "Archived"],
  Sold: ["Available", "Archived"],
  Archived: ["Draft"],
};

export const ENQUIRY_TRANSITIONS: Record<EnquiryStatus, readonly EnquiryStatus[]> = {
  New: ["Contacted", "Closed", "Spam"],
  Contacted: ["Closed", "Spam"],
  Closed: ["Contacted"],
  Spam: ["New"],
};

export const TEST_DRIVE_TRANSITIONS: Record<TestDriveStatus, readonly TestDriveStatus[]> = {
  Pending: ["Confirmed", "Rejected", "Cancelled"],
  Confirmed: ["Completed", "Cancelled"],
  Rejected: [],
  Cancelled: [],
  Completed: [],
};

export function canTransition<S extends string>(
  table: Record<S, readonly S[]>,
  from: S,
  to: S,
): boolean {
  return table[from].includes(to);
}

/** Public-eligible statuses (SRS 1.5). Sold is included only when showSoldListings is on. */
export function publicStatuses(showSoldListings: boolean): CarStatus[] {
  return showSoldListings ? ["Available", "Reserved", "Sold"] : ["Available", "Reserved"];
}
