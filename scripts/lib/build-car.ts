import { generateCarSlug } from "@/lib/slug";
import { carInputSchema, getPublicationIssues, requiresPublicationChecks } from "@/validations/car";
import type { SeedCar } from "../seed-data";

const DAY = 24 * 60 * 60 * 1000;

/** Deterministic slug ("SEED-001" ends in s001, "DEMO-001" in d001), so URLs stay stable. */
function seedSlug(car: SeedCar): string {
  return generateCarSlug(car, car.stockNumber.toLowerCase().replace(/^([a-z])[a-z]*-/, "$1"));
}

/** A complete car document from a seed entry, held to the same rules as the admin form. */
export function buildCar(car: SeedCar, now: Date) {
  const { stockNumber, status, image, publishedDaysAgo, ...input } = car;
  const fields = carInputSchema.parse({ ...input, images: [] });
  const images = [
    {
      publicId: `seed/${image}`,
      url: `/images/seed/${image}.svg`,
      width: 1200,
      height: 900,
      format: "svg",
      alt: fields.title,
      order: 0,
      isPrimary: true,
    },
  ];

  if (requiresPublicationChecks(status)) {
    const issues = getPublicationIssues({ ...fields, images });
    if (issues.length > 0) {
      throw new Error(
        `${stockNumber} cannot be ${status}: ${issues.map((i) => i.message).join("; ")}`,
      );
    }
  }

  const publishedAt =
    publishedDaysAgo !== undefined ? new Date(now.getTime() - publishedDaysAgo * DAY) : undefined;

  return {
    ...fields,
    slug: seedSlug(car),
    stockNumber,
    status,
    images,
    publishedAt,
    statusHistory: [
      {
        from: null,
        to: "Draft",
        changedBy: null,
        changedAt: publishedAt ?? now,
        note: "Seed data",
      },
      ...(status !== "Draft"
        ? [
            {
              from: "Draft",
              to: status,
              changedBy: null,
              changedAt: publishedAt ?? now,
              note: "Seed data",
            },
          ]
        : []),
    ],
  };
}
