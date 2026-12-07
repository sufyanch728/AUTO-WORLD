/** Listing slugs (SRS 8.3.1, FR-DETAIL-001, BR-019). */

export const SLUG_MAX_LENGTH = 100;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(slug);
}

/** Lowercase, ASCII, hyphen-separated. Accents are folded ("Citroën" -> "citroen"). */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const SUFFIX_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // no look-alikes (l, 1, o, 0)

/** Short random suffix that keeps generated slugs unique. */
export function slugSuffix(length = 5): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => SUFFIX_ALPHABET[b % SUFFIX_ALPHABET.length]).join("");
}

/**
 * Generated at creation from brand, model, year and a short unique suffix, e.g.
 * "toyota-corolla-2022-k7f3q". Falls back to the title when brand/model are not set yet.
 */
export function generateCarSlug(
  car: { brand?: string; model?: string; year?: number; title?: string },
  suffix: string = slugSuffix(),
): string {
  const base =
    slugify([car.brand, car.model, car.year].filter(Boolean).join(" ")) ||
    slugify(car.title ?? "") ||
    "car";
  const room = SLUG_MAX_LENGTH - suffix.length - 1;
  return `${base.slice(0, room).replace(/-+$/, "")}-${suffix}`;
}
