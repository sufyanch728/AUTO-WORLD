import {
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { z } from "zod";

/** Shared field rules (SRS 8.3). Every schema here is enforced on the server. */

export const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

/** Optional free text: trimmed, "" when absent. */
export const optionalText = (max: number) => z.string().trim().max(max).default("");

export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid id")
  .transform((v) => v.toLowerCase());

/** Valid address, max 254 characters, stored lowercase (8.3.2, 8.3.3). */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Enter a valid email address"));

/** Optional email: "" means not set. */
export const optionalEmailSchema = z.union([z.literal(""), emailSchema]).default("");

export const httpsUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .pipe(z.url({ protocol: /^https$/, error: "Must be an https:// URL" }));

/**
 * A stored image's address: an https URL (Cloudinary) or a path to a file this site serves
 * itself (seed images under /images, development uploads under /uploads).
 */
export const imageUrlSchema = z.union([
  httpsUrlSchema,
  z
    .string()
    .trim()
    .max(512)
    .regex(/^\/(images|uploads)\/(?!.*\.\.)[\w\-./]+$/, "Must be an https:// URL"),
]);

/**
 * The hero background video: an https link (Cloudinary or elsewhere), a video uploaded in
 * development (/uploads/videos), or empty for none.
 */
export const optionalVideoUrlSchema = z
  .union([
    z.literal(""),
    httpsUrlSchema,
    z
      .string()
      .trim()
      .regex(/^\/uploads\/videos\/[0-9a-f-]{36}\.(mp4|webm)$/, "Must be an https:// URL"),
  ])
  .default("");

export const optionalHttpsUrlSchema = z.union([z.literal(""), httpsUrlSchema]).default("");

/** 24-hour "HH:MM". */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");

export function minutesOfDay(time: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidCurrency(code: string): boolean {
  return /^[A-Z]{3}$/.test(code) && Intl.supportedValuesOf("currency").includes(code);
}

export function isValidLocale(tag: string): boolean {
  try {
    return Intl.getCanonicalLocales(tag).length === 1;
  } catch {
    return false;
  }
}

export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((c): c is CountryCode => isSupportedCountry(c), "Unknown country code");

/**
 * Normalizes a phone number to E.164 using the site's default country (8.3.2).
 * Returns null when it cannot be parsed or has fewer than 7 / more than 15 digits.
 */
export function normalizePhone(input: string, defaultCountry: string): string | null {
  const country = isSupportedCountry(defaultCountry) ? defaultCountry : undefined;
  const parsed = parsePhoneNumberFromString(input.trim(), country);
  if (!parsed) return null;
  const digits = parsed.number.slice(1).length; // E.164 without "+"
  if (digits < 7 || digits > 15 || !parsed.isPossible()) return null;
  return parsed.number;
}

export const phoneSchema = (defaultCountry: string) =>
  z
    .string()
    .trim()
    .max(32)
    .transform((value, ctx) => {
      const e164 = normalizePhone(value, defaultCountry);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: "Enter a valid phone number" });
        return z.NEVER;
      }
      return e164;
    });
