import { describe, expect, it } from "vitest";
import { carHref, inventoryHref } from "@/config/inventory";
import { formatMileage, formatPrice } from "@/lib/format";
import cloudinaryLoader, { cloudinaryUrl, isCloudinaryImage } from "@/lib/image-loader";

describe("formatting (FR-SET-002)", () => {
  it("formats whole prices in the site currency and locale", () => {
    const pkr = formatPrice(7_250_000, { currency: "PKR", locale: "en-PK" });
    expect(pkr).toMatch(/7,250,000/);
    expect(pkr).not.toMatch(/\.00/);
    expect(formatPrice(25_000, { currency: "USD", locale: "en-US" })).toBe("$25,000");
  });

  it("falls back gracefully on an unusable locale", () => {
    expect(formatPrice(1000, { currency: "PKR", locale: "not a locale!!" })).toBe("PKR 1,000");
  });

  it("formats mileage with the site unit", () => {
    expect(formatMileage(18_500, "km", "en-PK")).toBe("18,500 km");
    expect(formatMileage(11_500, "mi", "en-US")).toBe("11,500 mi");
  });
});

describe("inventory links (FR-CAT-011, FR-HOME-006)", () => {
  it("builds /cars links with only the filters that are set", () => {
    expect(inventoryHref()).toBe("/cars");
    expect(inventoryHref({ brand: "Mercedes-Benz" })).toBe("/cars?brand=Mercedes-Benz");
    expect(inventoryHref({ bodyType: "SUV", brand: "Toyota", query: "" })).toBe(
      "/cars?brand=Toyota&body=SUV",
    );
  });

  it("encodes slugs in detail links", () => {
    expect(carHref("toyota-corolla-2022-ab2cd")).toBe("/cars/toyota-corolla-2022-ab2cd");
  });
});

describe("image loader (SRS 9.2)", () => {
  const src = "https://res.cloudinary.com/demo/image/upload/v1712/cars/corolla.jpg";

  it("adds width, format and quality transformations to Cloudinary URLs", () => {
    expect(cloudinaryUrl(src, 640)).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640,c_limit/v1712/cars/corolla.jpg",
    );
    expect(cloudinaryLoader({ src, width: 320, quality: 75 })).toContain("q_75,w_320");
    expect(isCloudinaryImage(src)).toBe(true);
  });

  it("leaves other sources to the built-in optimizer", () => {
    expect(cloudinaryUrl("https://example.com/a.jpg", 640)).toBeNull();
    expect(isCloudinaryImage("/uploads/cars/a.jpg")).toBe(false);
  });
});
