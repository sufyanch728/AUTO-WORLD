import type { PublicCarDetail } from "@/services/car-detail";
import type { SiteSettings } from "@/validations/site-settings";
import { formatMileage, formatPrice } from "./format";

/** SEO helpers (FR-SEO-001, 002, 004). */

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** The listing's SEO title when set, otherwise "Title Year" (FR-SEO-001). */
export function carMetaTitle(car: PublicCarDetail): string {
  if (car.seo.metaTitle) return car.seo.metaTitle;
  return car.year && !car.title.includes(String(car.year)) ? `${car.title} ${car.year}` : car.title;
}

/** The listing's SEO description when set, otherwise a generated one up to 160 characters. */
export function carMetaDescription(car: PublicCarDetail, settings: SiteSettings): string {
  if (car.seo.metaDescription) return car.seo.metaDescription;
  const { regional } = settings;
  const parts = [
    [car.year, car.condition?.toLowerCase(), car.title].filter(Boolean).join(" "),
    car.price !== undefined ? formatPrice(car.price, regional) : null,
    car.mileage !== undefined
      ? formatMileage(car.mileage, regional.mileageUnit, regional.locale)
      : null,
    car.fuelType,
    car.transmission,
  ].filter(Boolean);
  const text = `${parts.join(" · ")}. Available at ${settings.identity.dealershipName}.`;
  return text.length <= 160 ? text : `${text.slice(0, 157).trimEnd()}…`;
}

const AVAILABILITY = {
  Available: "https://schema.org/InStock",
  Reserved: "https://schema.org/LimitedAvailability",
  Sold: "https://schema.org/SoldOut",
} as const;

/** schema.org Car with an accurate price, currency and availability (FR-SEO-002). */
export function carJsonLd(car: PublicCarDetail, settings: SiteSettings, url: string) {
  const availability = AVAILABILITY[car.status as keyof typeof AVAILABILITY];
  return {
    "@context": "https://schema.org",
    "@type": "Car",
    name: car.title,
    url,
    ...(car.description && { description: car.description.slice(0, 5000) }),
    ...(car.images.length && { image: car.images.slice(0, 10).map((i) => absoluteUrl(i.url)) }),
    ...(car.brand && { brand: { "@type": "Brand", name: car.brand } }),
    ...(car.model && { model: car.model }),
    ...(car.year && { vehicleModelDate: String(car.year) }),
    ...(car.condition && {
      itemCondition:
        car.condition === "New"
          ? "https://schema.org/NewCondition"
          : "https://schema.org/UsedCondition",
    }),
    ...(car.mileage !== undefined && {
      mileageFromOdometer: {
        "@type": "QuantitativeValue",
        value: car.mileage,
        unitCode: settings.regional.mileageUnit === "km" ? "KMT" : "SMI",
      },
    }),
    ...(car.fuelType && { fuelType: car.fuelType }),
    ...(car.transmission && { vehicleTransmission: car.transmission }),
    ...(car.bodyType && { bodyType: car.bodyType }),
    ...(car.exteriorColour && { color: car.exteriorColour }),
    ...(car.seats && { seatingCapacity: car.seats }),
    ...(car.drivetrain && { driveWheelConfiguration: car.drivetrain }),
    ...(car.price !== undefined &&
      availability && {
        offers: {
          "@type": "Offer",
          price: car.price,
          priceCurrency: settings.regional.currency,
          availability,
          url,
          seller: { "@type": "AutoDealer", name: settings.identity.dealershipName },
        },
      }),
  };
}

/** Serializes JSON-LD for a <script> tag without allowing "</script>" breakouts. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
