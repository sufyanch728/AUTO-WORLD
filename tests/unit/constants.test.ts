import { describe, expect, it } from "vitest";
import {
  CAR_TRANSITIONS,
  ENQUIRY_TRANSITIONS,
  TEST_DRIVE_TRANSITIONS,
  canTransition,
  publicStatuses,
} from "@/config/constants";

describe("status transitions (SRS 8.4)", () => {
  it("allows publishing a draft and blocks skipping straight from Archived to Available", () => {
    expect(canTransition(CAR_TRANSITIONS, "Draft", "Available")).toBe(true);
    expect(canTransition(CAR_TRANSITIONS, "Archived", "Available")).toBe(false);
    expect(canTransition(CAR_TRANSITIONS, "Archived", "Draft")).toBe(true);
  });

  it("only completes a test drive after confirmation", () => {
    expect(canTransition(TEST_DRIVE_TRANSITIONS, "Pending", "Completed")).toBe(false);
    expect(canTransition(TEST_DRIVE_TRANSITIONS, "Confirmed", "Completed")).toBe(true);
  });

  it("treats rejected, cancelled and completed test drives as final", () => {
    for (const s of ["Rejected", "Cancelled", "Completed"] as const) {
      expect(TEST_DRIVE_TRANSITIONS[s]).toHaveLength(0);
    }
  });

  it("lets an enquiry marked as spam be restored", () => {
    expect(canTransition(ENQUIRY_TRANSITIONS, "Spam", "New")).toBe(true);
  });
});

describe("public-eligible statuses (SRS 1.5)", () => {
  it("hides Sold unless the setting is on, and never shows Draft or Archived", () => {
    expect(publicStatuses(false)).toEqual(["Available", "Reserved"]);
    expect(publicStatuses(true)).toEqual(["Available", "Reserved", "Sold"]);
    expect(publicStatuses(true)).not.toContain("Draft");
    expect(publicStatuses(true)).not.toContain("Archived");
  });
});
