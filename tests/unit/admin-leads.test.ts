import { describe, expect, it } from "vitest";
import { formatDateTime } from "@/lib/format";
import { testDriveStatusEmail } from "@/lib/lead-notifications";
import {
  enquiryListQuerySchema,
  enquiryUpdateSchema,
  testDriveListQuerySchema,
  testDriveUpdateSchema,
} from "@/validations/admin-leads";
import { resolveSiteSettings, settingsUpdateSchema } from "@/validations/site-settings";

const at = "2026-01-01T00:00:00.000Z";

describe("admin lead input", () => {
  it("parses list queries leniently", () => {
    expect(
      enquiryListQuerySchema.parse({
        status: "Spam",
        type: "general",
        from: "2026-02-30",
        page: "x",
      }),
    ).toEqual({
      q: "",
      status: "Spam",
      type: "general",
      from: undefined,
      to: undefined,
      page: 1,
    });
    expect(testDriveListQuerySchema.parse({ status: "open", to: "2026-12-31" })).toMatchObject({
      status: "open",
      to: "2026-12-31",
    });
    expect(testDriveListQuerySchema.parse({ status: "bogus" }).status).toBe("all");
  });

  it("needs a change and the loaded version", () => {
    expect(enquiryUpdateSchema.safeParse({ expectedUpdatedAt: at }).success).toBe(false);
    expect(enquiryUpdateSchema.safeParse({ status: "Closed" }).success).toBe(false);
    expect(
      enquiryUpdateSchema.parse({ adminNote: null, expectedUpdatedAt: at }).adminNote,
    ).toBeNull();
    expect(
      enquiryUpdateSchema.safeParse({ adminNote: "x".repeat(1001), expectedUpdatedAt: at }).success,
    ).toBe(false);
    expect(
      testDriveUpdateSchema.parse({ status: "Confirmed", note: "  ", expectedUpdatedAt: at }),
    ).toEqual({
      status: "Confirmed",
      note: "",
      confirmOverlap: false,
      expectedUpdatedAt: at,
    });
  });

  it("validates a settings update as a whole", () => {
    const settings = resolveSiteSettings({});
    expect(settingsUpdateSchema.safeParse({ settings, expectedUpdatedAt: null }).success).toBe(
      true,
    );
    const bad = settingsUpdateSchema.safeParse({
      settings: { ...settings, regional: { ...settings.regional, currency: "XYZ1" } },
      expectedUpdatedAt: null,
    });
    expect(bad.success).toBe(false);
  });
});

describe("dates and emails", () => {
  it("formats dates in the business timezone (FR-SET-004)", () => {
    const iso = "2026-12-10T19:30:00.000Z";
    expect(formatDateTime(iso, { locale: "en-GB", timezone: "Asia/Karachi" }, "date")).toBe(
      "11 Dec 2026",
    );
    expect(formatDateTime(iso, { locale: "en-GB", timezone: "America/New_York" }, "date")).toBe(
      "10 Dec 2026",
    );
  });

  it("emails the customer on confirmation, rejection and cancellation only (UC-06)", () => {
    const settings = resolveSiteSettings({
      identity: { dealershipName: "Volt" },
      contact: { phone: "+92 42 1" },
    });
    const lead = {
      name: "Ali",
      email: "ali@example.test",
      phone: "+923214445566",
      requestedAt: new Date("2026-12-10T06:00:00Z"),
      timezone: "Asia/Karachi",
      carSnapshot: { title: "Honda Civic", slug: "honda-civic" },
    };
    const confirmed = testDriveStatusEmail(lead, "Confirmed", settings)!;
    expect(confirmed.subject).toBe("Test drive confirmed – Honda Civic");
    expect(confirmed.text).toContain("Your test drive is confirmed for");
    expect(confirmed.text).toContain("– Volt");
    expect(testDriveStatusEmail(lead, "Rejected", settings)?.text).toContain("can't offer");
    expect(testDriveStatusEmail(lead, "Completed", settings)).toBeNull();
  });
});
