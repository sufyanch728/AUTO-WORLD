import "server-only";
import type { Types } from "mongoose";
import type { ImageLookup } from "@/lib/cloudinary";
import { imageProblem } from "@/lib/cloudinary";
import { connectToDatabase } from "@/lib/db";
import { SITE_SETTINGS_ID, SiteSettingsModel } from "@/models";
import { resolveSiteSettings, type SiteSettings } from "@/validations/site-settings";

/**
 * Site settings editing (SRS 5.12, FR-SET-001 to 007). One document; saves carry the
 * updatedAt value the administrator loaded (null before the first save). Changing the
 * currency needs explicit confirmation and never converts stored prices (FR-SET-002).
 */

export type EditableSettings = { settings: SiteSettings; updatedAt: string | null };

export type SettingsResult =
  | { kind: "ok"; value: EditableSettings; currencyChanged: boolean }
  | { kind: "conflict"; message: string }
  | { kind: "invalid"; message: string; fields: Record<string, string> }
  | { kind: "needs-confirmation"; message: string };

export const SETTINGS_STALE =
  "Settings were changed by someone else since you opened them. Reload to see the latest version.";

type StoredDoc = Record<string, unknown> & { _id: string; updatedAt?: Date };

export async function getEditableSettings(): Promise<EditableSettings> {
  await connectToDatabase();
  const doc = await SiteSettingsModel.findById(SITE_SETTINGS_ID).lean<StoredDoc>();
  return { settings: resolveSiteSettings(doc), updatedAt: doc?.updatedAt?.toISOString() ?? null };
}

type ImageRef = SiteSettings["identity"]["logo"];

/**
 * Logo and hero image: an unchanged image keeps its stored URL; a new one must be an
 * upload in this site's folder, looked up in Cloudinary (never a browser-supplied URL).
 */
async function resolveImage(
  next: ImageRef,
  stored: ImageRef,
  lookup: ImageLookup | null,
): Promise<{ image: ImageRef } | { error: string }> {
  if (!next) return { image: null };
  if (stored && next.publicId === stored.publicId) return { image: { ...stored, alt: next.alt } };
  if (!lookup) return { error: "Image uploads are not set up, so a new image cannot be used." };
  const found = await lookup(next.publicId);
  if (!found) return { error: "The uploaded image could not be found. Please upload it again." };
  const problem = imageProblem(found);
  if (problem) return { error: problem };
  return {
    image: {
      publicId: found.publicId,
      url: found.url,
      ...(found.width && { width: found.width }),
      ...(found.height && { height: found.height }),
      alt: next.alt,
    },
  };
}

export async function saveSettings(
  input: SiteSettings,
  options: { expectedUpdatedAt: string | null; confirmCurrencyChange: boolean },
  adminId: string,
  lookup: ImageLookup | null,
): Promise<SettingsResult> {
  await connectToDatabase();
  const doc = await SiteSettingsModel.findById(SITE_SETTINGS_ID).lean<StoredDoc>();
  const loaded = doc?.updatedAt?.toISOString() ?? null;
  if (loaded !== options.expectedUpdatedAt) return { kind: "conflict", message: SETTINGS_STALE };

  const current = resolveSiteSettings(doc);
  const currencyChanged = input.regional.currency !== current.regional.currency;
  if (currencyChanged && !options.confirmCurrencyChange) {
    return {
      kind: "needs-confirmation",
      message: `Change the currency from ${current.regional.currency} to ${input.regional.currency}? Stored prices are not converted: a price of 1,000,000 stays 1,000,000 in the new currency.`,
    };
  }

  const logo = await resolveImage(input.identity.logo, current.identity.logo, lookup);
  if ("error" in logo) {
    return { kind: "invalid", message: logo.error, fields: { "identity.logo": logo.error } };
  }
  const hero = await resolveImage(input.content.hero.image, current.content.hero.image, lookup);
  if ("error" in hero) {
    return { kind: "invalid", message: hero.error, fields: { "content.hero.image": hero.error } };
  }

  const settings: SiteSettings = {
    ...input,
    identity: { ...input.identity, logo: logo.image },
    content: { ...input.content, hero: { ...input.content.hero, image: hero.image } },
  };
  const set = { ...settings, updatedBy: adminId as unknown as Types.ObjectId };

  let saved: StoredDoc | null;
  if (doc) {
    saved = await SiteSettingsModel.findOneAndUpdate(
      { _id: SITE_SETTINGS_ID, updatedAt: doc.updatedAt },
      { $set: set },
      { returnDocument: "after", lean: true },
    );
  } else {
    try {
      saved = (await SiteSettingsModel.create({ _id: SITE_SETTINGS_ID, ...set })).toObject();
    } catch (error) {
      if ((error as { code?: number }).code === 11000) saved = null;
      else throw error;
    }
  }
  if (!saved) return { kind: "conflict", message: SETTINGS_STALE };
  return {
    kind: "ok",
    value: { settings: resolveSiteSettings(saved), updatedAt: saved.updatedAt!.toISOString() },
    currencyChanged,
  };
}
