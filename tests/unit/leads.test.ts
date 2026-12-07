import { describe, expect, it } from "vitest";
import { listHref, parseListParam, parseRemovedParam } from "@/config/lists";
import { compareRows } from "@/components/cars/compare-view";
import { priceBand } from "@/lib/analytics";
import { parseStoredList } from "@/lib/browser-lists";
import { enquiryNotificationEmail, testDriveAcknowledgementEmail } from "@/lib/lead-notifications";
import { zodFieldErrors } from "@/lib/public-form";
import { rateLimit, windowKey } from "@/lib/rate-limit";
import { clientIp, isSameOrigin, readJsonBody } from "@/lib/request";
import { checkSpamSignals } from "@/lib/spam";
import {
  bookableDates,
  isValidSlot,
  localDateOf,
  slotsForDate,
  zonedTimeToUtc,
} from "@/lib/test-drive-slots";
import { enquiryInputSchema, testDriveInputSchema } from "@/validations/lead";
import { resolveSiteSettings } from "@/validations/site-settings";

const settings = resolveSiteSettings({});
const policy = settings.testDrivePolicy; // Mon–Sat 10:00–18:00, 60 min, 24 h notice, 30 days
const KHI = "Asia/Karachi"; // UTC+5, no daylight saving
// Monday 7 Dec 2026, 09:00 in Karachi.
const now = new Date("2026-12-07T04:00:00Z");

describe("test-drive slots (FR-TD-003, BR-008)", () => {
  it("converts business wall-clock times to UTC, across daylight saving", () => {
    expect(zonedTimeToUtc("2026-12-09", 600, KHI).toISOString()).toBe("2026-12-09T05:00:00.000Z");
    expect(zonedTimeToUtc("2026-03-09", 600, "America/New_York").toISOString()).toBe(
      "2026-03-09T14:00:00.000Z",
    );
    expect(zonedTimeToUtc("2026-11-02", 600, "America/New_York").toISOString()).toBe(
      "2026-11-02T15:00:00.000Z",
    );
    expect(localDateOf(new Date("2026-12-07T20:00:00Z"), KHI)).toBe("2026-12-08");
  });

  it("offers whole slots within opening hours after the minimum notice", () => {
    expect(slotsForDate(policy, KHI, "2026-12-07", now)).toEqual([]); // today: within 24 h
    const tomorrow = slotsForDate(policy, KHI, "2026-12-08", now).map((s) => s.minutes / 60);
    expect(tomorrow).toEqual([10, 11, 12, 13, 14, 15, 16, 17]); // 09:00 + 24 h = 09:00, so all
    const later = new Date("2026-12-07T08:30:00Z"); // 13:30 local
    expect(slotsForDate(policy, KHI, "2026-12-08", later)[0]?.minutes).toBe(14 * 60);
  });

  it("skips non-working days, past dates, the far future and bad input", () => {
    expect(slotsForDate(policy, KHI, "2026-12-13", now)).toEqual([]); // Sunday
    expect(slotsForDate(policy, KHI, "2026-12-01", now)).toEqual([]);
    expect(slotsForDate(policy, KHI, "2027-01-07", now)).toEqual([]); // > 30 days
    expect(slotsForDate(policy, KHI, "2026-02-30", now)).toEqual([]);
    const dates = bookableDates(policy, KHI, now);
    expect(dates[0]).toBe("2026-12-08");
    expect(dates).not.toContain("2026-12-13");
    expect(dates.at(-1)! <= "2027-01-06").toBe(true);
  });

  it("accepts only an offered slot instant", () => {
    expect(isValidSlot(new Date("2026-12-09T06:00:00Z"), policy, KHI, now)).toBe(true);
    expect(isValidSlot(new Date("2026-12-09T11:00:00+05:00"), policy, KHI, now)).toBe(true);
    expect(isValidSlot(new Date("2026-12-09T06:30:00Z"), policy, KHI, now)).toBe(false);
    expect(isValidSlot(new Date("2026-12-09T13:00:00Z"), policy, KHI, now)).toBe(false); // 18:00
    expect(isValidSlot(new Date("invalid"), policy, KHI, now)).toBe(false);
  });
});

describe("lead input (SRS 8.3.2)", () => {
  const ctx = { defaultCountry: "PK", requireConsent: false };
  const base = {
    type: "general",
    source: "contact_page",
    name: " Ali ",
    message: "Do you offer finance?",
  };

  it("normalises email and phone and requires one of them", () => {
    const ok = enquiryInputSchema(ctx).parse({
      ...base,
      email: "A@Example.TEST",
      phone: "0300 1234567",
    });
    expect(ok).toMatchObject({ name: "Ali", email: "a@example.test", phone: "+923001234567" });
    const none = enquiryInputSchema(ctx).safeParse({ ...base, phone: "" });
    expect(none.success || zodFieldErrors(none.error)).toEqual({
      email: "Enter an email address or a phone number",
    });
    const bad = enquiryInputSchema(ctx).safeParse({ ...base, phone: "12" });
    expect(bad.success || zodFieldErrors(bad.error).phone).toBe("Enter a valid phone number");
  });

  it("ties vehicle enquiries to a car and requires consent when configured", () => {
    expect(
      enquiryInputSchema(ctx).safeParse({ ...base, type: "vehicle", email: "a@b.co" }).success,
    ).toBe(false);
    const strict = enquiryInputSchema({ ...ctx, requireConsent: true });
    expect(strict.safeParse({ ...base, email: "a@b.co" }).success).toBe(false);
    expect(strict.safeParse({ ...base, email: "a@b.co", consent: true }).success).toBe(true);
  });

  it("requires phone and a timestamp with offset for test drives", () => {
    const schema = testDriveInputSchema(ctx);
    const r = schema.safeParse({
      carId: "a".repeat(24),
      name: "Ali",
      requestedAt: "2026-12-09T06:00",
    });
    expect(r.success || zodFieldErrors(r.error)).toEqual({
      phone: "Enter your phone number",
      requestedAt: "Choose a date and time",
    });
  });
});

describe("spam and request checks (FR-ENQ-008, SRS 7.4)", () => {
  const t = 1_000_000;
  it("flags a filled honeypot and instant or missing timestamps", () => {
    expect(checkSpamSignals({ website: "", startedAt: t - 5000 }, t)).toBe("ok");
    expect(checkSpamSignals({ website: "x", startedAt: t - 5000 }, t)).toBe("honeypot");
    expect(checkSpamSignals({ startedAt: t - 1000 }, t)).toBe("too_fast");
    expect(checkSpamSignals({ startedAt: t + 1000 }, t)).toBe("too_fast");
    expect(checkSpamSignals({}, t)).toBe("too_fast");
  });

  it("checks the origin and reads the client address", () => {
    const req = (headers: Record<string, string>) =>
      new Request("http://site.test/api", { method: "POST", headers });
    expect(isSameOrigin(req({ host: "site.test", origin: "http://site.test" }))).toBe(true);
    expect(isSameOrigin(req({ host: "site.test", origin: "https://evil.test" }))).toBe(false);
    expect(isSameOrigin(req({ host: "site.test", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isSameOrigin(req({ host: "site.test" }))).toBe(true);
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(req({}))).toBe("unknown");
  });

  it("rejects oversized or non-JSON bodies", async () => {
    const post = (body: string, type = "application/json") =>
      new Request("http://site.test/api", {
        method: "POST",
        headers: { "content-type": type },
        body,
      });
    expect(await readJsonBody(post('{"a":1}'))).toEqual({ ok: true, data: { a: 1 } });
    expect(await readJsonBody(post("{oops"))).toEqual({ ok: false, reason: "invalid" });
    expect(await readJsonBody(post("a=1", "application/x-www-form-urlencoded"))).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await readJsonBody(post(JSON.stringify({ a: "x".repeat(20_000) })))).toEqual({
      ok: false,
      reason: "too_large",
    });
  });
});

describe("rate limiting (BR-015)", () => {
  it("uses fixed windows with hashed client ids", () => {
    const a = windowKey("form", "1.2.3.4", 600, 1_200_000);
    expect(a.key).not.toContain("1.2.3.4");
    expect(a.resetInSeconds).toBe(600);
    expect(windowKey("form", "1.2.3.4", 600, 1_799_000).key).toBe(a.key);
    expect(windowKey("form", "1.2.3.4", 600, 1_800_000).key).not.toBe(a.key);
  });

  it("allows up to the limit, then reports when to retry; fails open on store errors", async () => {
    const counts = new Map<string, number>();
    const store = async (key: string) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts.get(key)!;
    };
    const rule = { limit: 2, windowSeconds: 600 };
    expect((await rateLimit("t", "ip", rule, store)).ok).toBe(true);
    expect((await rateLimit("t", "ip", rule, store)).ok).toBe(true);
    const third = await rateLimit("t", "ip", rule, store);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
    const broken = async () => {
      throw new Error("down");
    };
    expect((await rateLimit("t", "ip", rule, broken)).ok).toBe(true);
  });
});

describe("compare and favourites (FR-COMP, FR-FAV)", () => {
  it("parses list URLs and stored lists defensively", () => {
    expect(parseListParam("a-1,B-2,a-1,bad slug,,c-3,d-4", 3)).toEqual(["a-1", "b-2", "c-3"]);
    expect(parseListParam(undefined, 3)).toEqual([]);
    expect(parseRemovedParam("2")).toBe(2);
    expect(parseRemovedParam("-1")).toBe(0);
    expect(listHref("compare", ["a-1", "b-2"], 1)).toBe("/compare?cars=a-1,b-2&removed=1");
    expect(listHref("favourites", [])).toBe("/favourites");
    expect(parseStoredList('["a-1","a-1","<x>",3]')).toEqual(["a-1"]);
  });

  it("shows Not provided for missing specifications", () => {
    const rows = compareRows({ ...settings.regional, currency: "USD", locale: "en-US" });
    const car = {
      id: "1",
      slug: "x",
      title: "X",
      status: "Available",
      features: [],
      images: [],
      seo: {},
      image: null,
    } as never;
    const values = Object.fromEntries(
      rows.filter((r) => r.label !== "Status").map((r) => [r.label, r.value(car)]),
    );
    expect(new Set(Object.values(values))).toEqual(new Set(["Not provided"]));
    const ev = rows
      .find((r) => r.label === "Engine capacity")!
      .value({ ...(car as object), fuelType: "Electric" } as never);
    expect(ev).toBe("Not applicable");
  });

  it("bands prices without revealing them", () => {
    expect(priceBand(7_250_000)).toBe("1000000-10000000");
    expect(priceBand(undefined)).toBeUndefined();
  });
});

describe("lead emails (FR-ENQ-007, FR-TD-005, 006)", () => {
  const car = { title: "Kia Sportage", slug: "kia-sportage", price: 100 };
  it("names the car and the customer's contact details for the dealership", () => {
    const mail = enquiryNotificationEmail(
      {
        type: "vehicle",
        name: "Ali",
        email: "a@example.test",
        message: "Hello there!",
        carSnapshot: car,
      },
      settings,
    );
    expect(mail.subject).toBe("New enquiry: Kia Sportage");
    expect(mail.text).toContain("/cars/kia-sportage");
    expect(mail.text).toContain("a@example.test");
  });

  it("tells the customer the request is not yet confirmed", () => {
    const mail = testDriveAcknowledgementEmail(
      {
        name: "Ali",
        phone: "+923001234567",
        requestedAt: new Date("2026-12-09T06:00:00Z"),
        timezone: KHI,
        carSnapshot: car,
      },
      settings,
    );
    expect(mail.text).toMatch(/not yet confirmed/);
    expect(mail.text).toMatch(/11:00/);
  });
});
