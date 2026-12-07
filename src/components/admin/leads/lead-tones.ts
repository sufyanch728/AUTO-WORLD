import type { EnquiryStatus, TestDriveStatus } from "@/config/constants";

/** Badge tones for lead statuses in the admin queues. */
export const ENQUIRY_TONE: Record<EnquiryStatus, "success" | "warning" | "neutral" | "danger"> = {
  New: "success",
  Contacted: "warning",
  Closed: "neutral",
  Spam: "danger",
};

export const TEST_DRIVE_TONE: Record<
  TestDriveStatus,
  "success" | "warning" | "neutral" | "danger"
> = {
  Pending: "warning",
  Confirmed: "success",
  Rejected: "danger",
  Cancelled: "neutral",
  Completed: "neutral",
};
