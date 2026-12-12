import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSiteSettings } from "@/validations/site-settings";

/** Chat assistant leads land in the existing admin queues, marked as from the chatbot. */

const state = vi.hoisted(() => ({ car: null as null | { id: string; slug: string } }));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: () => {},
}));
// The cached public lookup needs the Next.js cache; the lead rules under test do not.
vi.mock("@/services/car-detail", () => ({
  getCarBySlug: async (slug: string) =>
    state.car && slug === state.car.slug
      ? {
          kind: "found",
          car: { ...state.car, title: "Corolla", status: "Available", features: [] },
        }
      : { kind: "not-found" },
}));

const { Car, Enquiry, RateLimitCounter, TestDriveRequest } = await import("@/models");
const { runTool } = await import("@/lib/chat/tools");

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

const settings = resolveSiteSettings({});
const ctx = {
  settings,
  now: new Date("2026-12-07T04:00:00Z"), // Monday 09:00 in Karachi
  ip: "198.51.100.7",
  requestId: "req-chat",
};

beforeEach(async () => {
  await Promise.all(
    [Car, Enquiry, TestDriveRequest, RateLimitCounter].map((m) => m.collection.deleteMany({})),
  );
  const _id = new Types.ObjectId();
  await Car.collection.insertOne({
    _id,
    slug: "corolla",
    title: "Corolla",
    price: 5000,
    status: "Available",
  });
  state.car = { id: _id.toString(), slug: "corolla" };
});

const save = async (input: Record<string, unknown>) =>
  JSON.parse(await runTool("save_lead", { name: "Ali Khan", phone: "03001234567", ...input }, ctx));

describe("save_lead against MongoDB", () => {
  it("creates a Pending test-drive request with source chatbot", async () => {
    const result = await save({
      kind: "test_drive",
      car_slug: "corolla",
      requested_at: "2026-12-09T06:00:00.000Z",
    });
    expect(result).toMatchObject({ ok: true, status: "Pending" });
    const saved = await TestDriveRequest.findOne().lean();
    expect(saved).toMatchObject({ source: "chatbot", status: "Pending", phone: "+923001234567" });
    expect(saved?.consentAt).toBeInstanceOf(Date);
  });

  it("refuses a slot outside the policy", async () => {
    const result = await save({
      kind: "test_drive",
      car_slug: "corolla",
      requested_at: "2026-12-13T06:00:00.000Z", // Sunday
    });
    expect(result.ok).toBe(false);
    expect(await TestDriveRequest.countDocuments()).toBe(0);
  });

  it("saves vehicle enquiries with source chatbot and returns duplicates once", async () => {
    const input = {
      kind: "enquiry",
      car_slug: "corolla",
      message: "Asked about the service history",
    };
    const first = await save(input);
    const second = await save(input);
    expect(second.reference).toBe(first.reference);
    const saved = await Enquiry.find().lean();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ type: "vehicle", source: "chatbot", status: "New" });
  });

  it("shares the public-form limit of five leads per ten minutes", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await save({ kind: "callback", message: `Call me about car ${i}` })).ok).toBe(true);
    }
    expect((await save({ kind: "callback", message: "One more" })).ok).toBe(false);
  });
});
