import { describe, expect, it } from "vitest";
import { activeFilterChips } from "@/components/cars/active-filters";
import { pageWindow } from "@/components/cars/pagination";
import { carSpecs } from "@/components/cars/spec-list";
import { carJsonLd, carMetaDescription, carMetaTitle, jsonLdScript } from "@/lib/seo";
import { toPublicDetail } from "@/services/car-detail";
import { allowedStatuses, buildInventoryMatch, textSearchExpression } from "@/services/inventory";
import {
  activeFilterCount,
  clearFiltersHref,
  parseInventoryQuery,
  parseInventorySearchParams,
  queryHref,
} from "@/validations/inventory";
import { resolveSiteSettings } from "@/validations/site-settings";

const settings = resolveSiteSettings({});
const regional = {
  ...settings.regional,
  currency: "USD",
  locale: "en-US",
  mileageUnit: "km" as const,
};

describe("inventory query parsing (FR-CAT-003 to 011)", () => {
  it("defaults to every listing, newest first, page 1", () => {
    const q = parseInventoryQuery({});
    expect(q).toMatchObject({ brands: [], sort: "newest", page: 1, pageSize: 12 });
    expect(q.q).toBeUndefined();
    expect(activeFilterCount(q)).toBe(0);
  });

  it("matches enum values case-insensitively and drops unknown ones", () => {
    const q = parseInventoryQuery({ body: ["suv", "SUV", "Spaceship"], fuel: "petrol" });
    expect(q.bodyTypes).toEqual(["SUV"]);
    expect(q.fuelTypes).toEqual(["Petrol"]);
  });

  it("ignores invalid numbers, sort and page instead of failing (FR-CAT-010)", () => {
    const q = parseInventoryQuery({
      minPrice: "-5",
      maxPrice: "abc",
      minYear: "1200",
      sort: "cheapest",
      page: "0",
      perPage: "999",
      maxMileage: "1e5",
    });
    expect(q).toMatchObject({ sort: "newest", page: 1, pageSize: 12 });
    expect(q.minPrice).toBeUndefined();
    expect(q.maxPrice).toBeUndefined();
    expect(q.minYear).toBeUndefined();
    expect(q.maxMileage).toBeUndefined();
  });

  it("swaps reversed ranges", () => {
    const q = parseInventoryQuery({
      minPrice: "9000",
      maxPrice: "1000",
      minYear: "2022",
      maxYear: "2018",
    });
    expect([q.minPrice, q.maxPrice, q.minYear, q.maxYear]).toEqual([1000, 9000, 2018, 2022]);
  });

  it("normalises the keyword and deduplicates brands case-insensitively", () => {
    const q = parseInventoryQuery({ q: "  toyota    corolla ", brand: ["Toyota", "toyota", ""] });
    expect(q.q).toBe("toyota corolla");
    expect(q.brands).toEqual(["toyota"]);
    expect(parseInventoryQuery({ q: "x".repeat(500) }).q).toHaveLength(100);
  });

  it("caps the year filters at the given latest year", () => {
    const q = parseInventoryQuery({ minYear: "2026", maxYear: "2031" }, { latestYear: 2027 });
    expect([q.minYear, q.maxYear]).toEqual([2026, undefined]);
  });

  it("reads repeated URLSearchParams values", () => {
    const q = parseInventorySearchParams(new URLSearchParams("fuel=Petrol&fuel=Hybrid&page=2"));
    expect(q.fuelTypes).toEqual(["Petrol", "Hybrid"]);
    expect(q.page).toBe(2);
  });

  it("builds canonical links that leave defaults out", () => {
    const q = parseInventoryQuery({ brand: "Kia", sort: "price_asc", page: "3", perPage: "24" });
    expect(queryHref(q)).toBe("/cars?brand=Kia&sort=price_asc&page=3&perPage=24");
    expect(queryHref(q, { page: 1, sort: "newest" })).toBe("/cars?brand=Kia&perPage=24");
    expect(clearFiltersHref(q)).toBe("/cars?sort=price_asc&perPage=24");
  });
});

describe("inventory match (SRS 11.2)", () => {
  it("requires every keyword and strips query operators", () => {
    expect(textSearchExpression('toyota "corolla" -hybrid')).toBe('"toyota" "corolla" "hybrid"');
    expect(textSearchExpression("a b c d e f g h i j").split(" ")).toHaveLength(8);
    expect(textSearchExpression(' " - ')).toBe("");
  });

  it("limits statuses to the public ones", () => {
    const sold = parseInventoryQuery({ status: "Sold" });
    expect(allowedStatuses(sold, false)).toEqual(["Available", "Reserved"]);
    expect(allowedStatuses(sold, true)).toEqual(["Sold"]);
    expect(allowedStatuses(parseInventoryQuery({}), true)).toEqual([
      "Available",
      "Reserved",
      "Sold",
    ]);
  });

  it("builds ranges and treats missing mileage as within any limit", () => {
    const match = buildInventoryMatch(
      parseInventoryQuery({ minPrice: "100", maxYear: "2020", maxMileage: "5000" }),
      false,
    );
    expect(match.price).toEqual({ $gte: 100 });
    expect(match.year).toEqual({ $lte: 2020 });
    expect(match.$or).toEqual([{ mileage: { $lte: 5000 } }, { mileage: null }]);
    expect(match.$text).toBeUndefined();
  });
});

describe("pagination window", () => {
  it("shows first, last and neighbours with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageWindow(1, 10)).toEqual([1, 2, "gap", 10]);
  });
});

describe("active filter chips (FR-CAT-007)", () => {
  it("gives each filter a link that removes only it and resets the page", () => {
    const q = parseInventoryQuery({ fuel: ["Petrol", "Hybrid"], maxPrice: "20000", page: "4" });
    const chips = activeFilterChips(q, regional);
    expect(chips.map((c) => c.label)).toEqual(["Petrol", "Hybrid", "Up to $20,000"]);
    expect(chips[0]?.href).toBe("/cars?fuel=Hybrid&maxPrice=20000");
    expect(chips[2]?.href).toBe("/cars?fuel=Petrol&fuel=Hybrid");
  });
});

const detail = (extra: Record<string, unknown> = {}) =>
  toPublicDetail({
    _id: "64b000000000000000000001",
    slug: "kia-sportage-2022",
    title: "Kia Sportage",
    brand: "Kia",
    model: "Sportage",
    year: 2022,
    condition: "Used",
    price: 21_000,
    mileage: 30_000,
    fuelType: "Petrol",
    transmission: "Automatic",
    bodyType: "SUV",
    engineCapacityCc: 2000,
    status: "Available",
    features: [],
    images: [
      { publicId: "b", url: "https://x/b.jpg", alt: "", isPrimary: false, order: 0 },
      { publicId: "a", url: "https://x/a.jpg", alt: "Front", isPrimary: true, order: 1 },
    ],
    ...extra,
  } as unknown as Parameters<typeof toPublicDetail>[0]);

describe("vehicle detail (FR-DETAIL-002, FR-SEO-001, 002)", () => {
  it("puts the primary image first and falls back to the title for alt text", () => {
    expect(detail().images.map((i) => [i.url, i.alt])).toEqual([
      ["https://x/a.jpg", "Front"],
      ["https://x/b.jpg", "Kia Sportage"],
    ]);
  });

  it("lists populated specs; engine capacity is not applicable to electric cars", () => {
    const specs = carSpecs(detail(), regional);
    expect(specs).toContainEqual({ label: "Mileage", value: "30,000 km" });
    expect(specs).toContainEqual({ label: "Engine capacity", value: "2,000 cc" });
    expect(specs.find((s) => s.label === "Seats")).toBeUndefined();
    const ev = carSpecs(detail({ fuelType: "Electric" }), regional);
    expect(ev).toContainEqual({ label: "Engine capacity", value: "Not applicable" });
  });

  it("generates meta title and description unless the listing sets them", () => {
    const s = { ...settings, regional };
    expect(carMetaTitle(detail())).toBe("Kia Sportage 2022");
    expect(carMetaTitle(detail({ seo: { metaTitle: "Custom" } }))).toBe("Custom");
    const description = carMetaDescription(detail(), s);
    expect(description).toContain("$21,000");
    expect(description.length).toBeLessThanOrEqual(160);
    expect(carMetaDescription(detail({ title: "x".repeat(300) }), s).length).toBeLessThanOrEqual(
      160,
    );
  });

  it("emits a schema.org Car with price, currency and availability", () => {
    const s = { ...settings, regional };
    const ld = carJsonLd(detail({ status: "Reserved" }), s, "https://site/cars/kia");
    expect(ld).toMatchObject({
      "@type": "Car",
      brand: { name: "Kia" },
      offers: {
        price: 21_000,
        priceCurrency: "USD",
        availability: "https://schema.org/LimitedAvailability",
      },
    });
    expect(jsonLdScript({ a: "</script>" })).not.toContain("</script>");
  });
});
