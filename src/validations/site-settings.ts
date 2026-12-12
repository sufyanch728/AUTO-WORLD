import { z } from "zod";
import { isAllowedMapEmbed } from "@/config/security";
import { SITE_DEFAULTS, SOCIAL_NETWORKS } from "@/config/site-defaults";
import {
  countryCodeSchema,
  imageUrlSchema,
  isValidCurrency,
  isValidLocale,
  isValidTimeZone,
  minutesOfDay,
  optionalEmailSchema,
  optionalHttpsUrlSchema,
  optionalVideoUrlSchema,
  optionalText,
  timeOfDaySchema,
  trimmed,
} from "./common";

/**
 * Site settings (SRS 8.3.4, FR-SET-001 to 007). This schema is the single definition of
 * the settings shape: it validates admin updates, and parsing a stored document (even
 * an empty or partial one) fills every missing value with its safe default (FR-SET-005).
 */

const D = SITE_DEFAULTS;

export const imageRefSchema = z.object({
  publicId: trimmed(1, 255),
  url: imageUrlSchema,
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  alt: optionalText(150),
});

const openingHoursDaySchema = z
  .object({
    day: z.number().int().min(0).max(6), // 0 = Sunday
    closed: z.boolean(),
    open: timeOfDaySchema.optional(),
    close: timeOfDaySchema.optional(),
  })
  .superRefine((d, ctx) => {
    if (d.closed) return;
    if (!d.open || !d.close) {
      ctx.addIssue({ code: "custom", message: "Opening and closing times are required" });
    } else if (minutesOfDay(d.open) >= minutesOfDay(d.close)) {
      ctx.addIssue({ code: "custom", path: ["close"], message: "Must be after opening time" });
    }
  });

const socialLinksSchema = z
  .object(
    Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, optionalHttpsUrlSchema])) as Record<
      (typeof SOCIAL_NETWORKS)[number],
      typeof optionalHttpsUrlSchema
    >,
  )
  .partial();

export const siteSettingsSchema = z.object({
  identity: z
    .object({
      dealershipName: trimmed(1, 80).default(D.identity.dealershipName),
      logo: imageRefSchema.nullable().default(null),
      aboutContent: optionalText(10_000),
    })
    .prefault({}),

  contact: z
    .object({
      phone: optionalText(32),
      email: optionalEmailSchema,
      address: optionalText(300),
      whatsappNumber: z
        .string()
        .trim()
        .regex(/^(\+[1-9]\d{6,14})?$/, "Use international format, e.g. +923001234567")
        .default(""),
      mapEmbedUrl: optionalHttpsUrlSchema,
      openingHours: z
        .array(openingHoursDaySchema)
        .max(7)
        .refine((days) => new Set(days.map((d) => d.day)).size === days.length, "Each weekday once")
        .default([]),
      socialLinks: socialLinksSchema.default({}),
    })
    .prefault({}),

  regional: z
    .object({
      currency: z
        .string()
        .trim()
        .toUpperCase()
        .refine(isValidCurrency, "Use an ISO 4217 code such as PKR")
        .default(D.regional.currency),
      locale: z.string().trim().refine(isValidLocale, "Unknown locale").default(D.regional.locale),
      defaultCountry: countryCodeSchema.default(D.regional.defaultCountry),
      timezone: z
        .string()
        .trim()
        .refine(isValidTimeZone, "Use an IANA timezone such as Asia/Karachi")
        .default(D.regional.timezone),
      mileageUnit: z.enum(["km", "mi"]).default(D.regional.mileageUnit),
    })
    .prefault({}),

  inventory: z
    .object({
      showSoldListings: z.boolean().default(D.inventory.showSoldListings),
      featuredLimit: z.number().int().min(1).max(24).default(D.inventory.featuredLimit),
    })
    .prefault({}),

  testDrivePolicy: z
    .object({
      workingDays: z
        .array(z.number().int().min(0).max(6))
        .min(1, "Choose at least one working day")
        .max(7)
        .transform((days) => [...new Set(days)].sort((a, b) => a - b))
        .default([...D.testDrivePolicy.workingDays]),
      startTime: timeOfDaySchema.default(D.testDrivePolicy.startTime),
      endTime: timeOfDaySchema.default(D.testDrivePolicy.endTime),
      slotMinutes: z.number().int().min(15).max(240).default(D.testDrivePolicy.slotMinutes),
      minNoticeHours: z.number().int().min(0).max(168).default(D.testDrivePolicy.minNoticeHours),
      maxAdvanceDays: z.number().int().min(1).max(365).default(D.testDrivePolicy.maxAdvanceDays),
    })
    .superRefine((p, ctx) => {
      const window = minutesOfDay(p.endTime) - minutesOfDay(p.startTime);
      if (window <= 0) {
        ctx.addIssue({ code: "custom", path: ["endTime"], message: "Must be after start time" });
      } else if (p.slotMinutes > window) {
        ctx.addIssue({
          code: "custom",
          path: ["slotMinutes"],
          message: "Slot is longer than the working day",
        });
      }
    })
    .prefault({}),

  leads: z
    .object({
      notificationEmail: optionalEmailSchema,
      requireConsent: z.boolean().default(D.leads.requireConsent),
    })
    .prefault({}),

  content: z
    .object({
      hero: z
        .object({
          headline: trimmed(1, 120).default(D.content.hero.headline),
          text: optionalText(300).default(D.content.hero.text),
          ctaLabel: trimmed(1, 40).default(D.content.hero.ctaLabel),
          image: imageRefSchema.nullable().default(null),
          videoUrl: optionalVideoUrlSchema,
        })
        .prefault({}),
      testimonials: z
        .array(z.object({ author: trimmed(1, 80), quote: trimmed(1, 500) }))
        .max(12)
        .default([]),
      highlights: z
        .array(z.object({ title: trimmed(1, 60), text: optionalText(200) }))
        .max(8)
        .default([]),
    })
    .prefault({}),
});

export type SiteSettings = z.infer<typeof siteSettingsSchema>;

/** PATCH /api/admin/settings: the full settings, the version loaded (null before the first save). */
export const settingsUpdateSchema = z
  .object({
    settings: siteSettingsSchema,
    expectedUpdatedAt: z.iso
      .datetime({ offset: true, message: "Reload the settings and try again" })
      .nullable(),
    confirmCurrencyChange: z.boolean().default(false),
  })
  .superRefine(({ settings }, ctx) => {
    // The contact page can only frame map providers the Content-Security-Policy allows.
    const map = settings.contact.mapEmbedUrl;
    if (map && !isAllowedMapEmbed(map))
      ctx.addIssue({
        code: "custom",
        path: ["settings", "contact", "mapEmbedUrl"],
        message: "Use an embed link from Google Maps, OpenStreetMap or Bing Maps",
      });
  });
export type SiteSettingsInput = z.input<typeof siteSettingsSchema>;

/**
 * Turns a stored document into complete settings. Invalid stored groups are replaced by
 * their defaults instead of failing the whole site (FR-SET-005).
 */
export function resolveSiteSettings(stored: unknown): SiteSettings {
  const full = siteSettingsSchema.safeParse(stored ?? {});
  if (full.success) return full.data;

  const source = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const merged: Record<string, unknown> = {};
  for (const key of Object.keys(siteSettingsSchema.shape) as Array<keyof SiteSettings>) {
    const group = siteSettingsSchema.shape[key].safeParse(source[key]);
    merged[key] = group.success ? group.data : undefined;
  }
  return siteSettingsSchema.parse(merged);
}
