import { describe, expect, it } from "vitest";
import { generateCarSlug, isValidSlug, slugify } from "@/lib/slug";
import { carInputSchema, getPublicationIssues, maxModelYear } from "@/validations/car";
import { normalizePhone } from "@/validations/common";
import { enquiryInputSchema, testDriveInputSchema } from "@/validations/lead";
import { resolveSiteSettings, siteSettingsSchema } from "@/validations/site-settings";

const CAR_ID = "65a1b2c3d4e5f6a7b8c9d0e1";

describe("site settings (SRS 8.3.4, FR-SET-005)", () => {
  it("fills every default when nothing is stored", () => {
    const s = resolveSiteSettings(undefined);
    expect(s.identity.dealershipName).toBe("Dealership");
    expect(s.regional).toEqual({
      currency: "PKR",
      locale: "en-PK",
      defaultCountry: "PK",
      timezone: "Asia/Karachi",
      mileageUnit: "km",
    });
    expect(s.inventory).toEqual({ showSoldListings: false, featuredLimit: 6 });
    expect(s.testDrivePolicy.workingDays).toEqual([1, 2, 3, 4, 5, 6]);
    expect(s.leads).toEqual({ notificationEmail: "", requireConsent: false });
    expect(s.content.hero.ctaLabel).toBe("Browse cars");
    expect(s.contact.openingHours).toEqual([]);
  });

  it("keeps stored values and defaults the rest", () => {
    const s = resolveSiteSettings({ identity: { dealershipName: "Volt Motors" } });
    expect(s.identity.dealershipName).toBe("Volt Motors");
    expect(s.regional.currency).toBe("PKR");
  });

  it("replaces only an invalid stored group with its defaults", () => {
    const s = resolveSiteSettings({
      identity: { dealershipName: "Volt Motors" },
      regional: { currency: "NOT-A-CODE" },
    });
    expect(s.identity.dealershipName).toBe("Volt Motors");
    expect(s.regional.currency).toBe("PKR");
  });

  it("rejects bad admin input: currency, timezone, policy window, http links", () => {
    const bad = siteSettingsSchema.safeParse({
      regional: { currency: "XYZ", timezone: "Mars/Olympus" },
      testDrivePolicy: { startTime: "18:00", endTime: "10:00" },
      contact: { socialLinks: { instagram: "http://insecure.example" } },
    });
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(
      expect.arrayContaining([
        "regional.currency",
        "regional.timezone",
        "testDrivePolicy.endTime",
        "contact.socialLinks.instagram",
      ]),
    );
  });

  it("requires open and close times on open days, once per weekday", () => {
    const r = siteSettingsSchema.safeParse({
      contact: {
        openingHours: [
          { day: 1, closed: false, open: "10:00" },
          { day: 1, closed: true },
        ],
      },
    });
    expect(r.success).toBe(false);
  });
});

describe("vehicle input and publication (SRS 8.3.1, BR-003)", () => {
  it("allows a draft with only a title", () => {
    expect(carInputSchema.safeParse({ title: "Untitled draft" }).success).toBe(true);
  });

  it("enforces ranges: year, price, seats, engine capacity", () => {
    expect(carInputSchema.safeParse({ title: "Car", year: 1899 }).success).toBe(false);
    expect(carInputSchema.safeParse({ title: "Car", year: maxModelYear() + 1 }).success).toBe(
      false,
    );
    expect(carInputSchema.safeParse({ title: "Car", year: maxModelYear() }).success).toBe(true);
    expect(carInputSchema.safeParse({ title: "Car", price: -1 }).success).toBe(false);
    expect(carInputSchema.safeParse({ title: "Car", price: 10.5 }).success).toBe(false);
    expect(carInputSchema.safeParse({ title: "Car", seats: 16 }).success).toBe(false);
    expect(carInputSchema.safeParse({ title: "Car", engineCapacityCc: 10_001 }).success).toBe(
      false,
    );
  });

  it("rejects engine capacity on electric vehicles", () => {
    const r = carInputSchema.safeParse({
      title: "EV",
      fuelType: "Electric",
      engineCapacityCc: 1500,
    });
    expect(r.success).toBe(false);
  });

  it("requires exactly one primary image and https image URLs", () => {
    const img = (publicId: string, isPrimary: boolean) => ({
      publicId,
      url: `https://res.cloudinary.com/demo/image/upload/${publicId}.jpg`,
      isPrimary,
    });
    expect(carInputSchema.safeParse({ title: "Car", images: [img("a", false)] }).success).toBe(
      false,
    );
    expect(
      carInputSchema.safeParse({ title: "Car", images: [img("a", true), img("b", true)] }).success,
    ).toBe(false);
    expect(
      carInputSchema.safeParse({ title: "Car", images: [img("a", true), img("b", false)] }).success,
    ).toBe(true);
    expect(
      carInputSchema.safeParse({
        title: "Car",
        images: [{ publicId: "a", url: "http://insecure/a.jpg", isPrimary: true }],
      }).success,
    ).toBe(false);
  });

  it("de-duplicates features case-insensitively and caps their count", () => {
    const r = carInputSchema.parse({ title: "Car", features: ["Sunroof", "sunroof", "ABS"] });
    expect(r.features).toEqual(["sunroof", "ABS"]);
    const tooMany = Array.from({ length: 51 }, (_, i) => `Feature ${i}`);
    expect(carInputSchema.safeParse({ title: "Car", features: tooMany }).success).toBe(false);
  });

  it("lists every missing publication field", () => {
    const fields = getPublicationIssues({}).map((i) => i.field);
    expect(fields).toEqual([
      "brand",
      "model",
      "year",
      "condition",
      "price",
      "fuelType",
      "transmission",
      "description",
      "images",
    ]);
  });

  it("needs mileage only for used vehicles", () => {
    const base = {
      brand: "Toyota",
      model: "Corolla",
      year: 2022,
      price: 5_000_000,
      fuelType: "Petrol" as const,
      transmission: "Automatic" as const,
      description: "Clean",
      images: [{ publicId: "a", url: "https://x/a.jpg", isPrimary: true }],
    };
    expect(getPublicationIssues({ ...base, condition: "New" })).toEqual([]);
    expect(getPublicationIssues({ ...base, condition: "Used" }).map((i) => i.field)).toEqual([
      "mileage",
    ]);
    expect(getPublicationIssues({ ...base, condition: "Used", mileage: 0 })).toEqual([]);
  });
});

describe("slugs (SRS 8.3.1)", () => {
  it("builds lowercase URL-safe slugs from brand, model and year", () => {
    expect(generateCarSlug({ brand: "Mercedes-Benz", model: "C 200", year: 2021 }, "ab2cd")).toBe(
      "mercedes-benz-c-200-2021-ab2cd",
    );
    expect(slugify("Citroën C4 Picasso!")).toBe("citroen-c4-picasso");
    expect(generateCarSlug({ title: "Untitled draft" }, "x")).toBe("untitled-draft-x");
  });

  it("generates valid slugs with a random suffix", () => {
    const a = generateCarSlug({ brand: "Toyota", model: "Corolla", year: 2022 });
    const b = generateCarSlug({ brand: "Toyota", model: "Corolla", year: 2022 });
    expect(isValidSlug(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(isValidSlug("Bad Slug")).toBe(false);
    expect(isValidSlug("trailing-")).toBe(false);
  });
});

describe("leads (SRS 8.3.2)", () => {
  const ctx = { defaultCountry: "PK", requireConsent: false };

  it("normalizes phone numbers to E.164 with the default country", () => {
    expect(normalizePhone("0300 1234567", "PK")).toBe("+923001234567");
    expect(normalizePhone("+44 20 7946 0958", "PK")).toBe("+442079460958");
    expect(normalizePhone("12", "PK")).toBeNull();
    expect(normalizePhone("not a phone", "PK")).toBeNull();
  });

  it("requires an email or a phone on enquiries", () => {
    const base = {
      type: "general",
      source: "contact_page",
      name: "Sara",
      message: "Do you accept trade-ins?",
    };
    expect(enquiryInputSchema(ctx).safeParse(base).success).toBe(false);
    const ok = enquiryInputSchema(ctx).parse({ ...base, phone: "0300-1234567", email: "" });
    expect(ok.phone).toBe("+923001234567");
    expect(ok.email).toBe("");
  });

  it("lowercases email and requires a car on vehicle enquiries", () => {
    const base = {
      type: "vehicle",
      source: "vehicle_detail",
      name: "Sara",
      email: "Sara@Example.COM",
      message: "Is this still available?",
    };
    expect(enquiryInputSchema(ctx).safeParse(base).success).toBe(false);
    expect(enquiryInputSchema(ctx).parse({ ...base, carId: CAR_ID }).email).toBe(
      "sara@example.com",
    );
  });

  it("enforces name and message lengths", () => {
    const r = enquiryInputSchema(ctx).safeParse({
      type: "general",
      source: "contact_page",
      name: " S ",
      email: "s@example.com",
      message: "Too short",
    });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0])).toEqual(["name", "message"]);
  });

  it("requires consent only when the setting is on", () => {
    const input = {
      carId: CAR_ID,
      name: "Ali Raza",
      phone: "03214445566",
      requestedAt: "2027-01-05T06:00:00Z",
    };
    expect(testDriveInputSchema(ctx).safeParse(input).success).toBe(true);
    const strict = testDriveInputSchema({ ...ctx, requireConsent: true });
    expect(strict.safeParse(input).success).toBe(false);
    expect(strict.safeParse({ ...input, consent: true }).success).toBe(true);
  });

  it("requires a phone and a timezone-qualified time for test drives", () => {
    const schema = testDriveInputSchema(ctx);
    expect(
      schema.safeParse({ carId: CAR_ID, name: "Ali", requestedAt: "2027-01-05T06:00:00Z" }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        carId: CAR_ID,
        name: "Ali",
        phone: "03214445566",
        requestedAt: "2027-01-05T11:00",
      }).success,
    ).toBe(false);
  });
});
