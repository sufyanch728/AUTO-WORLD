import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { rateLimit } from "@/lib/rate-limit";
import { Car, Enquiry, RateLimitCounter, TestDriveRequest } from "@/models";
import { createEnquiry, createTestDriveRequest } from "@/services/leads";
import { enquiryInputSchema, testDriveInputSchema } from "@/validations/lead";
import { resolveSiteSettings } from "@/validations/site-settings";

/** Lead creation and the MongoDB rate-limit store against a real MongoDB (UC-02, UC-03, BR-015). */

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  process.env.MONGODB_URI = server.getUri();
  await mongoose.connect(server.getUri(), { autoIndex: false });
  await RateLimitCounter.createIndexes();
}, 120_000);

afterAll(async () => {
  delete process.env.MONGODB_URI;
  await mongoose.disconnect();
  await server?.stop();
});

const settings = resolveSiteSettings({}); // Asia/Karachi, Mon–Sat 10–18, 24 h notice
const ctx = { defaultCountry: "PK", requireConsent: false };
const now = new Date("2026-12-07T04:00:00Z"); // Monday 09:00 in Karachi
const SLOT = "2026-12-09T06:00:00.000Z"; // Wednesday 11:00

const ids: Record<string, string> = {};

beforeEach(async () => {
  await Promise.all([Car, Enquiry, TestDriveRequest].map((m) => m.collection.deleteMany({})));
  const cars = ["Available", "Reserved", "Sold", "Draft"].map((status) => ({
    _id: new Types.ObjectId(),
    slug: `car-${status.toLowerCase()}`,
    title: `${status} car`,
    price: 5000,
    status,
  }));
  await Car.collection.insertMany(cars);
  for (const c of cars) ids[c.status] = c._id.toString();
});

const enquiry = (fields: Record<string, unknown>) =>
  enquiryInputSchema(ctx).parse({
    type: "vehicle",
    source: "vehicle_detail",
    name: "Ali Khan",
    email: "ali@example.test",
    message: "Is this car still available?",
    ...fields,
  });

const testDrive = (fields: Record<string, unknown> = {}) =>
  testDriveInputSchema(ctx).parse({
    carId: ids.Available,
    name: "Sara",
    phone: "03001234567",
    requestedAt: SLOT,
    ...fields,
  });

describe("enquiries (FR-ENQ-005, 009, BR-009)", () => {
  it("saves a New enquiry with a car snapshot and history", async () => {
    const result = await createEnquiry(enquiry({ carId: ids.Available }), settings, now);
    expect(result).toMatchObject({ kind: "created", duplicate: false });
    const saved = await Enquiry.findOne().lean();
    expect(saved).toMatchObject({
      status: "New",
      source: "vehicle_detail",
      carSnapshot: { title: "Available car", slug: "car-available", price: 5000 },
    });
    expect(saved?.statusHistory).toHaveLength(1);
    expect(saved?.consentAt).toBeUndefined();
  });

  it("accepts Reserved cars, Sold ones only while shown, never Draft", async () => {
    expect((await createEnquiry(enquiry({ carId: ids.Reserved }), settings, now)).kind).toBe(
      "created",
    );
    expect((await createEnquiry(enquiry({ carId: ids.Sold }), settings, now)).kind).toBe(
      "rejected",
    );
    const shown = resolveSiteSettings({ inventory: { showSoldListings: true } });
    expect((await createEnquiry(enquiry({ carId: ids.Sold }), shown, now)).kind).toBe("created");
    expect((await createEnquiry(enquiry({ carId: ids.Draft }), shown, now)).kind).toBe("rejected");
    expect(await Enquiry.countDocuments()).toBe(2);
  });

  it("returns the original record for an identical submission within two minutes", async () => {
    const input = enquiry({ type: "general", source: "contact_page" });
    const first = await createEnquiry(input, settings, now);
    const again = await createEnquiry(input, settings, new Date(now.getTime() + 60_000));
    expect(again).toMatchObject({ kind: "created", duplicate: true });
    expect(first.kind === "created" && again.kind === "created" && again.id === first.id).toBe(
      true,
    );
    const other = await createEnquiry(
      { ...input, message: "A different question entirely" },
      settings,
      now,
    );
    expect(other).toMatchObject({ duplicate: false });
    expect(await Enquiry.countDocuments()).toBe(2);
  });
});

describe("test-drive requests (FR-TD-003, 004, 007, BR-007, 008)", () => {
  it("saves a Pending request in UTC with the business timezone", async () => {
    const result = await createTestDriveRequest(
      testDrive({ email: "sara@example.test" }),
      settings,
      now,
    );
    expect(result).toMatchObject({ kind: "created", duplicate: false });
    const saved = await TestDriveRequest.findOne().lean();
    expect(saved).toMatchObject({
      status: "Pending",
      timezone: "Asia/Karachi",
      phone: "+923001234567",
    });
    expect(saved?.requestedAt.toISOString()).toBe(SLOT);
  });

  it("rejects invalid slots and cars that are not Available right now", async () => {
    const off = await createTestDriveRequest(
      testDrive({ requestedAt: "2026-12-09T06:30:00Z" }),
      settings,
      now,
    );
    expect(off).toMatchObject({ kind: "rejected", field: "requestedAt" });
    const reserved = await createTestDriveRequest(
      testDrive({ carId: ids.Reserved }),
      settings,
      now,
    );
    expect(reserved).toMatchObject({ kind: "rejected", field: "carId" });
    // Sold after the page was opened (AC-008).
    await Car.collection.updateOne(
      { _id: new Types.ObjectId(ids.Available) },
      { $set: { status: "Sold" } },
    );
    expect((await createTestDriveRequest(testDrive(), settings, now)).kind).toBe("rejected");
    expect(await TestDriveRequest.countDocuments()).toBe(0);
  });

  it("treats a repeated request as the original one", async () => {
    await createTestDriveRequest(testDrive(), settings, now);
    expect(await createTestDriveRequest(testDrive(), settings, now)).toMatchObject({
      duplicate: true,
    });
    expect(await TestDriveRequest.countDocuments()).toBe(1);
  });
});

describe("MongoDB rate-limit store (BR-015)", () => {
  it("counts per client across calls and blocks past the limit", async () => {
    const rule = { limit: 3, windowSeconds: 600 };
    const results = await Promise.all(
      Array.from({ length: 5 }, () => rateLimit("it", "9.9.9.9", rule)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect((await rateLimit("it", "8.8.8.8", rule)).ok).toBe(true);
    const doc = await RateLimitCounter.findOne({ _id: /^it:/ }).lean();
    expect(doc?._id).not.toContain("9.9.9.9");
    expect(doc?.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
});
