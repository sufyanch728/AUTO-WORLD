import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ALL_MODELS,
  AdminUser,
  Car,
  Enquiry,
  SITE_SETTINGS_ID,
  SiteSettingsModel,
  TestDriveRequest,
} from "@/models";
import { resolveSiteSettings } from "@/validations/site-settings";

/** Models and indexes against a real (in-memory) MongoDB (SRS 8.2, 8.6). */

let server: MongoMemoryServer;

beforeAll(async () => {
  // First launch can be slow while antivirus scans the downloaded mongod binary.
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(server.getUri(), { autoIndex: false });
  for (const model of ALL_MODELS) await model.createIndexes();
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await server?.stop();
});

beforeEach(async () => {
  await Promise.all(ALL_MODELS.map((m) => m.collection.deleteMany({})));
});

const draft = (slug: string, extra: Record<string, unknown> = {}) => ({
  title: "Test car",
  slug,
  ...extra,
});

describe("cars", () => {
  it("defaults to Draft and accepts a title-only draft", async () => {
    const car = await Car.create(draft("test-car-aaaaa"));
    expect(car.status).toBe("Draft");
    expect(car.images).toEqual([]);
    expect(car.previousSlugs).toBeUndefined();
  });

  it("declares the SRS 8.6 indexes", async () => {
    const names = (await Car.collection.indexes()).map((i) => JSON.stringify(i.key));
    for (const key of [
      { slug: 1 },
      { previousSlugs: 1 },
      { stockNumber: 1 },
      { status: 1, publishedAt: -1 },
      { status: 1, featured: 1, featuredOrder: 1 },
      { status: 1, brand: 1 },
      { status: 1, price: 1 },
      { status: 1, year: -1 },
    ]) {
      expect(names).toContain(JSON.stringify(key));
    }
    expect(names.some((k) => k.includes('"_fts":"text"'))).toBe(true);
  });

  it("keeps slugs, previous slugs and stock numbers unique", async () => {
    await Car.create(draft("one-aaaaa", { previousSlugs: ["old-one"], stockNumber: "A1" }));
    await expect(Car.create(draft("one-aaaaa"))).rejects.toThrow(/duplicate key/);
    await expect(Car.create(draft("two-bbbbb", { previousSlugs: ["old-one"] }))).rejects.toThrow(
      /duplicate key/,
    );
    await expect(Car.create(draft("three-ccccc", { stockNumber: "A1" }))).rejects.toThrow(
      /duplicate key/,
    );
  });

  it("lets many listings have no previous slugs or stock number", async () => {
    await Car.create(draft("a-aaaaa", { stockNumber: "" }));
    await Car.create(draft("b-bbbbb"));
    expect(await Car.countDocuments()).toBe(2);
  });

  it("rejects negative or fractional prices and two primary images", async () => {
    await expect(Car.create(draft("p-aaaaa", { price: -1 }))).rejects.toThrow(/price/);
    await expect(Car.create(draft("p-bbbbb", { price: 99.5 }))).rejects.toThrow(/whole number/);
    const img = (id: string) => ({ publicId: id, url: `https://x/${id}.jpg`, isPrimary: true });
    await expect(Car.create(draft("p-ccccc", { images: [img("a"), img("b")] }))).rejects.toThrow(
      /primary/,
    );
  });

  it("refuses to save a stale copy (FR-ADM-014)", async () => {
    const { _id } = await Car.create(draft("stale-aaaaa"));
    const first = await Car.findById(_id).orFail();
    const second = await Car.findById(_id).orFail();
    first.price = 100;
    await first.save();
    second.price = 200;
    await expect(second.save()).rejects.toThrow(/No matching document/);
  });

  it("finds listings with the text index", async () => {
    await Car.create(
      draft("t-aaaaa", { title: "Toyota Corolla Altis", brand: "Toyota", model: "Corolla" }),
    );
    await Car.create(draft("t-bbbbb", { title: "Honda Civic", brand: "Honda", model: "Civic" }));
    const hits = await Car.find({ $text: { $search: "corolla" } }).lean();
    expect(hits.map((h) => h.slug)).toEqual(["t-aaaaa"]);
  });
});

describe("leads", () => {
  const snapshot = { title: "Toyota Corolla", slug: "toyota-corolla-2022-aaaaa", price: 5_000_000 };

  it("requires an email or phone on enquiries, and a car on vehicle enquiries", async () => {
    const base = {
      type: "general",
      name: "Sara",
      message: "Do you accept trade-ins?",
      source: "contact_page",
    } as const;
    await expect(Enquiry.create(base)).rejects.toThrow(/email address or a phone/);
    await expect(
      Enquiry.create({ ...base, type: "vehicle", email: "s@example.com" }),
    ).rejects.toThrow(/vehicle enquiry/);
    const ok = await Enquiry.create({ ...base, email: "S@Example.com" });
    expect(ok.status).toBe("New");
    expect(ok.email).toBe("s@example.com");
  });

  it("stores test drives as Pending with an E.164 phone", async () => {
    const carId = new mongoose.Types.ObjectId();
    const base = {
      carId,
      carSnapshot: snapshot,
      name: "Ali",
      requestedAt: new Date(),
      timezone: "Asia/Karachi",
    };
    await expect(TestDriveRequest.create({ ...base, phone: "0300 1234567" })).rejects.toThrow(
      /phone/,
    );
    const ok = await TestDriveRequest.create({ ...base, phone: "+923001234567" });
    expect(ok.status).toBe("Pending");
  });
});

describe("admin users (SRS 8.3.3)", () => {
  it("never returns the password hash by default and keeps emails unique", async () => {
    await AdminUser.create({ name: "Admin", email: "Admin@Example.com", passwordHash: "hash" });
    const found = await AdminUser.findOne({ email: "admin@example.com" }).orFail();
    expect(found.passwordHash).toBeUndefined();
    expect(JSON.stringify(found.toJSON())).not.toContain('hash"');
    const withHash = await AdminUser.findOne({ email: "admin@example.com" })
      .select("+passwordHash")
      .orFail();
    expect(JSON.stringify(withHash.toJSON())).not.toContain("passwordHash");
    await expect(
      AdminUser.create({ name: "Other", email: "admin@example.com", passwordHash: "x" }),
    ).rejects.toThrow(/duplicate key/);
  });
});

describe("site settings document", () => {
  it("resolves a partial stored document with defaults", async () => {
    await SiteSettingsModel.create({
      _id: SITE_SETTINGS_ID,
      identity: { dealershipName: "Volt Motors" },
    });
    const doc = await SiteSettingsModel.findById(SITE_SETTINGS_ID).lean();
    const settings = resolveSiteSettings(doc);
    expect(settings.identity.dealershipName).toBe("Volt Motors");
    expect(settings.inventory.featuredLimit).toBe(6);
  });
});
