/**
 * Seeds demo data for local development and previews (SRS 15.1, Phase 3).
 *
 *   npm run seed            insert or update demo cars, settings (if none) and sample leads
 *   npm run seed -- --reset also delete existing demo cars and demo leads first
 *
 * Demo records are recognisable: cars have stock numbers starting "SEED-" and lead
 * emails end in "@example.test". Nothing else in the database is touched. Refuses to run
 * when NODE_ENV is production unless --allow-production is passed.
 */
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { generateCarSlug } from "@/lib/slug";
import {
  ALL_MODELS,
  Car,
  Enquiry,
  SITE_SETTINGS_ID,
  SiteSettingsModel,
  TestDriveRequest,
} from "@/models";
import { carInputSchema, getPublicationIssues, requiresPublicationChecks } from "@/validations/car";
import { siteSettingsSchema } from "@/validations/site-settings";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";
import {
  SEED_CARS,
  SEED_LEAD_EMAIL_DOMAIN,
  SEED_SITE_SETTINGS,
  SEED_STOCK_PREFIX,
  type SeedCar,
} from "./seed-data";

const DAY = 24 * 60 * 60 * 1000;

/** Deterministic slug so re-running the seed keeps URLs stable. */
function seedSlug(car: SeedCar): string {
  return generateCarSlug(
    car,
    car.stockNumber.toLowerCase().replace(SEED_STOCK_PREFIX.toLowerCase(), "s"),
  );
}

function buildCar(car: SeedCar, now: Date) {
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

async function main() {
  loadScriptEnv();
  const uri = getMongoUri();
  if (!uri) throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local first.");
  if (process.env.NODE_ENV === "production" && !hasFlag("--allow-production")) {
    throw new Error(
      "Refusing to seed with NODE_ENV=production. Pass --allow-production to override.",
    );
  }

  console.log(`Seeding ${describeMongoUri(uri)}`);
  await connectToDatabase();

  // Build every index declared in the models (SRS 8.6).
  for (const model of ALL_MODELS) await model.createIndexes();

  const leadEmail = new RegExp(`@${SEED_LEAD_EMAIL_DOMAIN.replace(".", "\\.")}$`);
  if (hasFlag("--reset")) {
    const [cars, enquiries, drives] = await Promise.all([
      Car.deleteMany({ stockNumber: { $regex: `^${SEED_STOCK_PREFIX}` } }),
      Enquiry.deleteMany({ email: leadEmail }),
      TestDriveRequest.deleteMany({ email: leadEmail }),
    ]);
    console.log(
      `Reset: removed ${cars.deletedCount} cars, ${enquiries.deletedCount} enquiries, ${drives.deletedCount} test drives`,
    );
  }

  // Settings: only created when none exist, so real settings are never overwritten.
  const settings = siteSettingsSchema.parse(SEED_SITE_SETTINGS);
  const settingsResult = await SiteSettingsModel.updateOne(
    { _id: SITE_SETTINGS_ID },
    { $setOnInsert: settings },
    { upsert: true },
  );
  console.log(
    settingsResult.upsertedCount ? "Created demo site settings" : "Kept existing site settings",
  );

  // Cars: upserted by stock number.
  const now = new Date();
  const docs = SEED_CARS.map((c) => buildCar(c, now));
  const carResult = await Car.bulkWrite(
    docs.map((doc) => ({
      updateOne: { filter: { stockNumber: doc.stockNumber }, update: { $set: doc }, upsert: true },
    })),
  );
  console.log(`Cars: ${carResult.upsertedCount} inserted, ${carResult.modifiedCount} updated`);

  // Sample leads, only when there are none yet.
  if ((await Enquiry.countDocuments({ email: leadEmail })) === 0) {
    const bySlug = new Map(
      (await Car.find({ stockNumber: { $regex: `^${SEED_STOCK_PREFIX}` } }).lean()).map((c) => [
        c.stockNumber,
        c,
      ]),
    );
    const snapshot = (stock: string) => {
      const car = bySlug.get(stock);
      if (!car) throw new Error(`Seed car ${stock} missing`);
      return {
        carId: car._id,
        carSnapshot: { title: car.title, slug: car.slug, price: car.price },
      };
    };
    const history = (to: string) => [{ from: null, to, changedBy: null, changedAt: now }];

    await Enquiry.create([
      {
        type: "vehicle",
        ...snapshot("SEED-001"),
        name: "Sara Ahmed",
        email: `sara@${SEED_LEAD_EMAIL_DOMAIN}`,
        phone: "+923001112233",
        message: "Is the Corolla still available? I would like to know about financing options.",
        source: "vehicle_detail",
        statusHistory: history("New"),
      },
      {
        type: "vehicle",
        ...snapshot("SEED-012"),
        name: "Usman Tariq",
        email: `usman@${SEED_LEAD_EMAIL_DOMAIN}`,
        message: "Can you share the service history for the Fortuner please?",
        source: "vehicle_detail",
        status: "Closed",
        statusHistory: history("Closed"),
      },
      {
        type: "general",
        name: "Hina Malik",
        email: `hina@${SEED_LEAD_EMAIL_DOMAIN}`,
        message: "Do you accept trade-ins? I have a 2018 City to exchange.",
        source: "contact_page",
        statusHistory: history("New"),
      },
    ]);

    const slot = (days: number, hour: number) => {
      // Slots in Asia/Karachi (UTC+5, no DST) for the default demo timezone.
      const d = new Date(now.getTime() + days * DAY);
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour - 5, 0));
    };
    await TestDriveRequest.create([
      {
        ...snapshot("SEED-002"),
        name: "Ali Raza",
        phone: "+923214445566",
        email: `ali@${SEED_LEAD_EMAIL_DOMAIN}`,
        requestedAt: slot(3, 11),
        timezone: settings.regional.timezone,
        statusHistory: history("Pending"),
      },
      {
        ...snapshot("SEED-003"),
        name: "Fatima Noor",
        phone: "+923337778899",
        email: `fatima@${SEED_LEAD_EMAIL_DOMAIN}`,
        requestedAt: slot(5, 15),
        timezone: settings.regional.timezone,
        status: "Confirmed",
        statusHistory: [
          { from: null, to: "Pending", changedBy: null, changedAt: now },
          { from: "Pending", to: "Confirmed", changedBy: null, changedAt: now },
        ],
      },
    ]);
    console.log("Created 3 sample enquiries and 2 sample test-drive requests");
  } else {
    console.log("Kept existing sample leads");
  }
}

main()
  .then(() => console.log("Seed complete."))
  .catch((error: unknown) => {
    console.error(`Seed failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
