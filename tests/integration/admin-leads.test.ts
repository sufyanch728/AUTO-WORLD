import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ImageLookup } from "@/lib/cloudinary";
import { AdminUser, Car, Enquiry, SiteSettingsModel, TestDriveRequest } from "@/models";
import {
  deleteEnquiry,
  deleteTestDrive,
  getEnquiry,
  getTestDrive,
  listEnquiries,
  listTestDrives,
  updateEnquiry,
  updateTestDrive,
} from "@/services/admin-leads";
import { getEditableSettings, saveSettings } from "@/services/admin-settings";
import { enquiryListQuerySchema, testDriveListQuerySchema } from "@/validations/admin-leads";
import { resolveSiteSettings } from "@/validations/site-settings";

/** Lead queues and settings against a real MongoDB (FR-CRM-001 to 010, FR-SET-001 to 007). */

let server: MongoMemoryServer;
let adminId: string;
let carId: Types.ObjectId;
const regional = { timezone: "Asia/Karachi", defaultCountry: "PK" };
const SLOT = 60;

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  process.env.MONGODB_URI = server.getUri();
  await mongoose.connect(server.getUri(), { autoIndex: false });
  await Promise.all([Car.createIndexes(), AdminUser.createIndexes()]);
}, 120_000);

afterAll(async () => {
  delete process.env.MONGODB_URI;
  await mongoose.disconnect();
  await server?.stop();
});

beforeEach(async () => {
  await Promise.all(
    [Car, Enquiry, TestDriveRequest, AdminUser, SiteSettingsModel].map((m) =>
      m.collection.deleteMany({}),
    ),
  );
  adminId = (
    await AdminUser.create({ name: "Owner", email: "o@example.test", passwordHash: "x".repeat(60) })
  ).id;
  carId = (
    await Car.create({
      title: "Honda Civic",
      slug: "honda-civic-abcde",
      status: "Available",
      price: 7_000_000,
    })
  )._id;
});

const snapshot = { title: "Honda Civic", slug: "honda-civic-abcde", price: 7_000_000 };

async function enquiry(over: Record<string, unknown> = {}) {
  return Enquiry.create({
    type: "vehicle",
    carId,
    carSnapshot: snapshot,
    name: "Sara Ahmed",
    phone: "+923001112233",
    email: "sara@example.test",
    message: "Is this car still available?",
    source: "vehicle_detail",
    ...over,
  });
}

async function drive(requestedAt: Date, over: Record<string, unknown> = {}) {
  return TestDriveRequest.create({
    carId,
    carSnapshot: snapshot,
    name: "Ali Raza",
    phone: "+923214445566",
    requestedAt,
    timezone: "Asia/Karachi",
    ...over,
  });
}

const enquiries = (q: Record<string, string> = {}) =>
  listEnquiries(enquiryListQuerySchema.parse(q), regional);
const drives = (q: Record<string, string> = {}) =>
  listTestDrives(testDriveListQuerySchema.parse(q), regional);

describe("enquiry queue (FR-CRM-001 to 004)", () => {
  it("lists newest first and filters by status, type, date and contact", async () => {
    await enquiry({ name: "Old One", createdAt: new Date("2026-03-01T10:00:00Z") });
    await enquiry({
      type: "general",
      carId: undefined,
      carSnapshot: undefined,
      source: "contact_page",
      name: "Hina Malik",
      phone: undefined,
      email: "hina@example.test",
      status: "Closed",
    });
    await enquiry({ name: "Newest" });

    expect((await enquiries()).items.map((e) => e.name)).toEqual([
      "Newest",
      "Hina Malik",
      "Old One",
    ]);
    expect((await enquiries({ status: "Closed" })).items.map((e) => e.name)).toEqual([
      "Hina Malik",
    ]);
    expect((await enquiries({ type: "general" })).meta.total).toBe(1);
    expect((await enquiries({ q: "hina@" })).items.map((e) => e.name)).toEqual(["Hina Malik"]);
    // A local-format number finds the stored E.164 one.
    expect((await enquiries({ q: "0300 1112233" })).meta.total).toBe(2);
    expect((await enquiries({ q: "0300 11" })).meta.total).toBe(2);
    // 1 March 15:00 in Karachi is inside 1 March; the range uses the business timezone.
    expect(
      (await enquiries({ from: "2026-03-01", to: "2026-03-01" })).items.map((e) => e.name),
    ).toEqual(["Old One"]);
    expect((await enquiries({ q: ".*" })).meta.total).toBe(0);
    expect((await enquiries()).counts).toEqual({ New: 2, Closed: 1 });
  });

  it("shows the live listing, or the snapshot once it is deleted", async () => {
    const e = await enquiry();
    expect((await getEnquiry(e.id))?.car).toEqual({
      kind: "live",
      id: carId.toString(),
      title: "Honda Civic",
      slug: "honda-civic-abcde",
      status: "Available",
    });
    await Car.deleteOne({ _id: carId });
    expect((await getEnquiry(e.id))?.car).toEqual({ kind: "snapshot", ...snapshot });
  });
});

describe("enquiry updates (FR-CRM-003, 007, 010)", () => {
  it("changes status along SRS 8.4.2 with history, and saves or clears the note", async () => {
    const e = await enquiry();
    const r = await updateEnquiry(
      e.id,
      {
        status: "Contacted",
        note: "Called",
        adminNote: "Prefers evenings",
        expectedUpdatedAt: e.updatedAt.toISOString(),
      },
      adminId,
    );
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.value.changedTo).toBe("Contacted");
    expect(r.value.enquiry).toMatchObject({ status: "Contacted", adminNote: "Prefers evenings" });
    expect(r.value.enquiry.statusHistory).toEqual([
      expect.objectContaining({ from: "New", to: "Contacted", changedBy: "Owner", note: "Called" }),
    ]);

    const bad = await updateEnquiry(
      e.id,
      { status: "New", expectedUpdatedAt: r.value.enquiry.updatedAt },
      adminId,
    );
    expect(bad).toMatchObject({
      kind: "conflict",
      message: expect.stringMatching(/Contacted to New/),
    });

    const cleared = await updateEnquiry(
      e.id,
      { adminNote: null, expectedUpdatedAt: r.value.enquiry.updatedAt },
      adminId,
    );
    expect(cleared.kind === "ok" && cleared.value).toMatchObject({ changedTo: null });
    expect(cleared.kind === "ok" && cleared.value.enquiry.adminNote).toBeUndefined();
    expect(cleared.kind === "ok" && cleared.value.enquiry.statusHistory).toHaveLength(1);
  });

  it("refuses a stale update", async () => {
    const e = await enquiry();
    const stale = e.updatedAt.toISOString();
    await updateEnquiry(e.id, { status: "Spam", expectedUpdatedAt: stale }, adminId);
    expect(
      await updateEnquiry(e.id, { status: "Closed", expectedUpdatedAt: stale }, adminId),
    ).toMatchObject({
      kind: "conflict",
    });
  });

  it("deletes permanently", async () => {
    const e = await enquiry();
    expect(await deleteEnquiry(e.id)).toBe(true);
    expect(await deleteEnquiry(e.id)).toBe(false);
    expect(await getEnquiry(e.id)).toBeNull();
  });
});

describe("test-drive queue (FR-CRM-005, FR-ADM-012)", () => {
  it("lists open requests in appointment order and flags cars that left Available", async () => {
    const later = await drive(new Date("2026-12-20T06:00:00Z"));
    await drive(new Date("2026-12-15T06:00:00Z"), { name: "Fatima Noor", status: "Confirmed" });
    await drive(new Date("2026-12-01T06:00:00Z"), { name: "Done", status: "Completed" });

    expect((await drives({ status: "open" })).items.map((t) => t.name)).toEqual([
      "Fatima Noor",
      "Ali Raza",
    ]);
    expect((await drives({ q: "fatima" })).meta.total).toBe(1);
    expect((await drives({ q: "0321 444" })).meta.total).toBe(3); // all share the number
    expect((await drives({ from: "2026-12-20" })).items.map((t) => t.id)).toEqual([later.id]);

    await Car.updateOne({ _id: carId }, { status: "Sold" });
    const flagged = (await drives({ status: "all" })).items;
    expect(flagged.map((t) => [t.name, t.flagged, t.carStatus])).toEqual(
      expect.arrayContaining([
        ["Ali Raza", true, "Sold"],
        ["Fatima Noor", true, "Sold"],
        ["Done", false, "Sold"],
      ]),
    );
  });
});

describe("test-drive updates (FR-CRM-006, 008, 009)", () => {
  const at = new Date("2026-12-15T06:00:00Z");

  it("warns about an overlapping confirmation and needs explicit confirmation", async () => {
    await drive(new Date(at.getTime() + 30 * 60_000), { name: "Fatima Noor", status: "Confirmed" });
    await drive(new Date(at.getTime() + SLOT * 60_000), {
      name: "Back to back",
      status: "Confirmed",
    });
    const t = await drive(at);
    expect((await getTestDrive(t.id, SLOT))?.overlaps.map((o) => o.name)).toEqual(["Fatima Noor"]);

    const input = {
      status: "Confirmed" as const,
      confirmOverlap: false,
      expectedUpdatedAt: t.updatedAt.toISOString(),
    };
    const warned = await updateTestDrive(t.id, input, adminId, { slotMinutes: SLOT });
    expect(warned).toMatchObject({
      kind: "needs-confirmation",
      overlaps: [expect.objectContaining({ name: "Fatima Noor" })],
    });
    expect((await TestDriveRequest.findById(t.id).lean())?.status).toBe("Pending");

    const ok = await updateTestDrive(t.id, { ...input, confirmOverlap: true }, adminId, {
      slotMinutes: SLOT,
    });
    expect(ok.kind === "ok" && ok.value).toMatchObject({
      changedTo: "Confirmed",
      overlaps: [expect.objectContaining({ name: "Fatima Noor" })],
      testDrive: { status: "Confirmed" },
    });
  });

  it("completes only after the slot has started, and final statuses stay final", async () => {
    const t = await drive(at, { status: "Confirmed" });
    const input = {
      status: "Completed" as const,
      confirmOverlap: false,
      expectedUpdatedAt: t.updatedAt.toISOString(),
    };
    expect(
      await updateTestDrive(t.id, input, adminId, {
        slotMinutes: SLOT,
        now: new Date(at.getTime() - 60_000),
      }),
    ).toMatchObject({ kind: "invalid" });
    const done = await updateTestDrive(t.id, input, adminId, {
      slotMinutes: SLOT,
      now: new Date(at.getTime() + 60_000),
    });
    expect(done.kind).toBe("ok");
    const version = done.kind === "ok" ? done.value.testDrive.updatedAt : "";
    expect(
      await updateTestDrive(
        t.id,
        { status: "Cancelled", confirmOverlap: false, expectedUpdatedAt: version },
        adminId,
        { slotMinutes: SLOT },
      ),
    ).toMatchObject({ kind: "conflict" });
  });

  it("deletes permanently", async () => {
    const t = await drive(at);
    expect(await deleteTestDrive(t.id)).toBe(true);
    expect(await deleteTestDrive("nope")).toBe(false);
  });
});

describe("settings (FR-SET-001 to 007)", () => {
  const uploads: ImageLookup = async (publicId) =>
    publicId.startsWith("site/")
      ? {
          publicId,
          url: `https://res.cloudinary.com/demo/image/upload/${publicId}.png`,
          width: 400,
          height: 100,
          format: "png",
          bytes: 5000,
        }
      : null;

  it("creates the document on first save and then requires the loaded version", async () => {
    const start = await getEditableSettings();
    expect(start.updatedAt).toBeNull();
    const settings = {
      ...start.settings,
      identity: { ...start.settings.identity, dealershipName: "Volt" },
    };
    const first = await saveSettings(
      settings,
      { expectedUpdatedAt: null, confirmCurrencyChange: false },
      adminId,
      null,
    );
    expect(first.kind).toBe("ok");
    expect((await getEditableSettings()).settings.identity.dealershipName).toBe("Volt");

    expect(
      await saveSettings(
        settings,
        { expectedUpdatedAt: null, confirmCurrencyChange: false },
        adminId,
        null,
      ),
    ).toMatchObject({ kind: "conflict" });
  });

  it("needs confirmation to change the currency and never touches prices", async () => {
    const { settings } = await getEditableSettings();
    const usd = { ...settings, regional: { ...settings.regional, currency: "USD" } };
    expect(
      await saveSettings(
        usd,
        { expectedUpdatedAt: null, confirmCurrencyChange: false },
        adminId,
        null,
      ),
    ).toMatchObject({ kind: "needs-confirmation" });
    const saved = await saveSettings(
      usd,
      { expectedUpdatedAt: null, confirmCurrencyChange: true },
      adminId,
      null,
    );
    expect(saved).toMatchObject({ kind: "ok", currencyChanged: true });
    expect((await Car.findById(carId).lean())?.price).toBe(7_000_000);
  });

  it("takes logo URLs from Cloudinary, keeps unchanged images and allows removal", async () => {
    const { settings } = await getEditableSettings();
    const withLogo = {
      ...settings,
      identity: {
        ...settings.identity,
        logo: { publicId: "site/logo", url: "https://evil.example/x.png", alt: "Logo" },
      },
    };
    const r = await saveSettings(
      withLogo,
      { expectedUpdatedAt: null, confirmCurrencyChange: false },
      adminId,
      uploads,
    );
    expect(r.kind === "ok" && r.value.settings.identity.logo).toEqual({
      publicId: "site/logo",
      url: "https://res.cloudinary.com/demo/image/upload/site/logo.png",
      width: 400,
      height: 100,
      alt: "Logo",
    });
    const version = r.kind === "ok" ? r.value.updatedAt : null;

    // Unchanged image, no uploads configured: kept as stored, alt updated.
    const sameLogo = {
      ...withLogo,
      identity: { ...withLogo.identity, logo: { ...withLogo.identity.logo, alt: "Brand" } },
    };
    const kept = await saveSettings(
      sameLogo,
      { expectedUpdatedAt: version, confirmCurrencyChange: false },
      adminId,
      null,
    );
    expect(kept.kind === "ok" && kept.value.settings.identity.logo).toMatchObject({
      url: "https://res.cloudinary.com/demo/image/upload/site/logo.png",
      alt: "Brand",
    });

    const foreign = {
      ...settings,
      identity: {
        ...settings.identity,
        logo: { publicId: "other/x", url: "https://evil.example/x.png", alt: "" },
      },
    };
    expect(
      await saveSettings(
        foreign,
        {
          expectedUpdatedAt: kept.kind === "ok" ? kept.value.updatedAt : null,
          confirmCurrencyChange: false,
        },
        adminId,
        uploads,
      ),
    ).toMatchObject({ kind: "invalid", fields: { "identity.logo": expect.any(String) } });

    const removed = await saveSettings(
      { ...settings, identity: { ...settings.identity, logo: null } },
      {
        expectedUpdatedAt: kept.kind === "ok" ? kept.value.updatedAt : null,
        confirmCurrencyChange: false,
      },
      adminId,
      null,
    );
    expect(removed.kind === "ok" && removed.value.settings.identity.logo).toBeNull();
    expect(
      resolveSiteSettings(await SiteSettingsModel.findById("site").lean()).identity.logo,
    ).toBeNull();
  });
});
