import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ImageLookup } from "@/lib/cloudinary";
import { AdminUser, Car, Enquiry, TestDriveRequest } from "@/models";
import {
  changeCarStatus,
  createCar,
  deleteCar,
  getAdminCar,
  listAdminCars,
  updateCar,
  type AdminCar,
} from "@/services/admin-cars";
import { getDashboardSummary } from "@/services/admin-dashboard";
import { adminCarSchema, adminCarUpdateSchema } from "@/validations/car";

/** Admin inventory against a real MongoDB (FR-ADM-001 to 014, BR-003, 011, 016, 017, 019). */

let server: MongoMemoryServer;
let adminId: string;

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
    [Car, Enquiry, TestDriveRequest, AdminUser].map((m) => m.collection.deleteMany({})),
  );
  const admin = await AdminUser.create({
    name: "Owner",
    email: "owner@example.test",
    passwordHash: "x".repeat(60),
  });
  adminId = admin.id;
});

const FOLDER = "site/cars";
const uploads: ImageLookup = async (publicId) =>
  publicId.startsWith(`${FOLDER}/`) && !publicId.endsWith("missing")
    ? {
        publicId,
        url: `https://res.cloudinary.com/demo/image/upload/v1/${publicId}.${publicId.endsWith("gif") ? "gif" : "jpg"}`,
        width: 1600,
        height: 1200,
        format: publicId.endsWith("gif") ? "gif" : "jpg",
        bytes: publicId.endsWith("huge") ? 11 * 1024 * 1024 : 300_000,
      }
    : null;

const publishable = {
  title: "2022 Honda Civic Oriel",
  brand: "Honda",
  model: "Civic",
  year: 2022,
  condition: "Used",
  price: 7_000_000,
  mileage: 15_000,
  fuelType: "Petrol",
  transmission: "Automatic",
  description: "One owner.",
  images: [{ publicId: `${FOLDER}/front`, alt: "", isPrimary: true }],
};

async function create(input: Record<string, unknown> = publishable): Promise<AdminCar> {
  const result = await createCar(adminCarSchema.parse(input), adminId, uploads);
  if (result.kind !== "ok") throw new Error(JSON.stringify(result));
  return result.value;
}

const edit = (car: AdminCar, patch: Record<string, unknown>) =>
  adminCarUpdateSchema.parse({
    ...car,
    images: car.images.map(({ publicId, alt, isPrimary }) => ({ publicId, alt, isPrimary })),
    ...patch,
    expectedUpdatedAt: car.updatedAt,
  });

async function publish(car: AdminCar, to = "Available" as const) {
  const r = await changeCarStatus(car.id, { to, expectedUpdatedAt: car.updatedAt }, adminId);
  if (r.kind !== "ok") throw new Error(JSON.stringify(r));
  return r.value.car;
}

describe("create (FR-ADM-003)", () => {
  it("starts as a Draft with a generated slug, history and verified images", async () => {
    const car = await create();
    expect(car.status).toBe("Draft");
    expect(car.slug).toMatch(/^honda-civic-2022-[a-z2-9]{5}$/);
    expect(car.statusHistory).toEqual([
      expect.objectContaining({ from: null, to: "Draft", changedBy: "Owner" }),
    ]);
    expect(car.images).toEqual([
      expect.objectContaining({
        publicId: `${FOLDER}/front`,
        url: `https://res.cloudinary.com/demo/image/upload/v1/${FOLDER}/front.jpg`,
        width: 1600,
        alt: "2022 Honda Civic Oriel", // alt defaults to the title
        isPrimary: true,
      }),
    ]);
  });

  it("needs only a title", async () => {
    const car = await create({ title: "Untitled draft" });
    expect(car).toMatchObject({ status: "Draft", images: [], features: [] });
    expect(car.slug).toMatch(/^untitled-draft-/);
  });

  it("refuses images that are not in Cloudinary, outside the folder or break BR-016", async () => {
    for (const [publicId, message] of [
      [`${FOLDER}/missing`, /could not be found/],
      ["elsewhere/x", /could not be found/],
      [`${FOLDER}/a.gif`, /JPEG, PNG/],
      [`${FOLDER}/huge`, /10 MB/],
    ] as const) {
      const r = await createCar(
        adminCarSchema.parse({ title: "Car", images: [{ publicId, isPrimary: true }] }),
        adminId,
        uploads,
      );
      expect(r.kind).toBe("invalid");
      expect(r.kind === "invalid" && r.message).toMatch(message);
    }
    const noUploads = await createCar(
      adminCarSchema.parse({ title: "Car", images: [{ publicId: `${FOLDER}/a` }] }),
      adminId,
      null,
    );
    expect(noUploads).toMatchObject({ kind: "invalid", message: /not set up/ });
    expect(await Car.countDocuments()).toBe(0);
  });

  it("keeps stock numbers and slugs unique", async () => {
    await create({ ...publishable, stockNumber: "A1", slug: "my-civic" });
    expect(
      await createCar(
        adminCarSchema.parse({ title: "Other", stockNumber: "A1" }),
        adminId,
        uploads,
      ),
    ).toMatchObject({
      kind: "conflict",
      fields: { stockNumber: expect.any(String) },
    });
    expect(
      await createCar(adminCarSchema.parse({ title: "Other", slug: "my-civic" }), adminId, uploads),
    ).toMatchObject({
      kind: "conflict",
      fields: { slug: expect.any(String) },
    });
  });
});

describe("edit (FR-ADM-004, 006, 008, 014)", () => {
  it("updates and clears fields, reorders images and reports removed ones", async () => {
    const car = await create({
      ...publishable,
      engine: "1.5 Turbo",
      images: [
        { publicId: `${FOLDER}/a`, isPrimary: true },
        { publicId: `${FOLDER}/b` },
        { publicId: `${FOLDER}/c` },
      ],
    });
    const r = await updateCar(
      car.id,
      edit(car, {
        engine: "",
        featured: true,
        featuredOrder: 2,
        seo: { metaTitle: "Civic for sale" },
        images: [
          { publicId: `${FOLDER}/c`, alt: "Rear", isPrimary: true },
          { publicId: `${FOLDER}/a`, alt: "" },
          { publicId: `${FOLDER}/new` },
        ],
      }),
      uploads,
    );
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    const saved = r.value.car;
    expect(saved.engine).toBeUndefined();
    expect(saved).toMatchObject({
      featured: true,
      featuredOrder: 2,
      seo: { metaTitle: "Civic for sale" },
    });
    expect(saved.images.map((i) => [i.publicId, i.order, i.isPrimary, i.alt])).toEqual([
      [`${FOLDER}/c`, 0, true, "Rear"],
      [`${FOLDER}/a`, 1, false, publishable.title],
      [`${FOLDER}/new`, 2, false, publishable.title],
    ]);
    expect(r.value.removedImages).toEqual([`${FOLDER}/b`]);
  });

  it("keeps stored image URLs; the browser cannot replace them", async () => {
    await Car.collection.insertOne({
      title: "Seeded car",
      slug: "seeded-car",
      status: "Draft",
      images: [
        { publicId: "seed/a", url: "/images/seed/a.svg", alt: "", order: 0, isPrimary: true },
      ],
      features: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const car = (await getAdminCar(String((await Car.findOne({ slug: "seeded-car" }))!._id)))!;
    const r = await updateCar(car.id, edit(car, { title: "Seeded car, edited" }), null);
    expect(r.kind === "ok" && r.value.car.images[0]).toMatchObject({ url: "/images/seed/a.svg" });
  });

  it("rejects a stale edit with a conflict (409)", async () => {
    const car = await create();
    const first = await updateCar(car.id, edit(car, { price: 6_900_000 }), uploads);
    expect(first.kind).toBe("ok");
    const second = await updateCar(car.id, edit(car, { price: 6_800_000 }), uploads);
    expect(second).toMatchObject({
      kind: "conflict",
      message: expect.stringMatching(/changed by someone else/),
    });
    expect((await Car.findById(car.id).lean())?.price).toBe(6_900_000);
  });

  it("keeps a public listing publishable", async () => {
    const live = await publish(await create());
    const r = await updateCar(live.id, edit(live, { price: null, images: [] }), uploads);
    expect(r).toMatchObject({
      kind: "invalid",
      issues: expect.arrayContaining([
        expect.objectContaining({ field: "price" }),
        expect.objectContaining({ field: "images" }),
      ]),
    });
  });

  it("keeps old slugs as redirects and lets a slug be taken back (BR-019)", async () => {
    const car = await create({ ...publishable, slug: "civic-one" });
    const renamed = await updateCar(car.id, edit(car, { slug: "civic-two" }), uploads);
    expect(renamed.kind === "ok" && renamed.value.car).toMatchObject({
      slug: "civic-two",
      previousSlugs: ["civic-one"],
    });
    const back = renamed.kind === "ok" ? renamed.value.car : car;
    const restored = await updateCar(back.id, edit(back, { slug: "civic-one" }), uploads);
    expect(restored.kind === "ok" && restored.value.car).toMatchObject({
      slug: "civic-one",
      previousSlugs: ["civic-two"],
    });

    const other = await create({ title: "Another car" });
    expect(await updateCar(other.id, edit(other, { slug: "civic-two" }), uploads)).toMatchObject({
      kind: "conflict",
      fields: { slug: expect.any(String) },
    });
  });

  it("reports a missing listing", async () => {
    const car = await create();
    expect(await updateCar(new Types.ObjectId().toString(), edit(car, {}), uploads)).toEqual({
      kind: "not-found",
    });
    expect(await updateCar("not-an-id", edit(car, {}), uploads)).toEqual({ kind: "not-found" });
  });
});

describe("status (FR-ADM-005, 007, 012, BR-017)", () => {
  it("blocks publishing until the publication fields and a primary image exist", async () => {
    const draft = await create({ title: "Bare draft", brand: "Kia" });
    const r = await changeCarStatus(
      draft.id,
      { to: "Available", expectedUpdatedAt: draft.updatedAt },
      adminId,
    );
    expect(r.kind).toBe("invalid");
    expect(r.kind === "invalid" && r.issues!.map((i) => i.field)).toEqual(
      expect.arrayContaining([
        "model",
        "year",
        "condition",
        "price",
        "fuelType",
        "description",
        "images",
      ]),
    );
  });

  it("publishes, records history and sets publishedAt once", async () => {
    const car = await create();
    const live = await publish(car);
    expect(live.status).toBe("Available");
    expect(live.publishedAt).toBeDefined();
    const reserved = await changeCarStatus(
      live.id,
      { to: "Reserved", note: "Deposit taken", expectedUpdatedAt: live.updatedAt },
      adminId,
    );
    expect(reserved.kind === "ok" && reserved.value.car.publishedAt).toBe(live.publishedAt);
    expect(reserved.kind === "ok" && reserved.value.car.statusHistory.at(-1)).toMatchObject({
      from: "Available",
      to: "Reserved",
      note: "Deposit taken",
      changedBy: "Owner",
    });
  });

  it("allows only the SRS 8.4.1 transitions", async () => {
    const car = await create();
    const archived = await changeCarStatus(
      car.id,
      { to: "Archived", expectedUpdatedAt: car.updatedAt },
      adminId,
    );
    expect(archived.kind).toBe("ok");
    const a = archived.kind === "ok" ? archived.value.car : car;
    expect(
      await changeCarStatus(a.id, { to: "Available", expectedUpdatedAt: a.updatedAt }, adminId),
    ).toMatchObject({
      kind: "conflict",
      message: "A Archived listing cannot be changed to Available.",
    });
    expect(
      (await changeCarStatus(a.id, { to: "Draft", expectedUpdatedAt: a.updatedAt }, adminId)).kind,
    ).toBe("ok");
  });

  it("counts open test-drive requests when a car leaves Available, without cancelling them", async () => {
    const live = await publish(await create());
    const base = {
      carId: live.id,
      carSnapshot: { title: live.title, slug: live.slug },
      name: "Ali Khan",
      phone: "+923001234567",
      requestedAt: new Date(Date.now() + 86_400_000),
      timezone: "Asia/Karachi",
    };
    await TestDriveRequest.create([
      { ...base, status: "Pending" },
      { ...base, status: "Confirmed" },
      { ...base, status: "Rejected" },
    ]);
    const r = await changeCarStatus(
      live.id,
      { to: "Sold", expectedUpdatedAt: live.updatedAt },
      adminId,
    );
    expect(r.kind === "ok" && r.value.openTestDrives).toBe(2);
    expect(
      await TestDriveRequest.countDocuments({ status: { $in: ["Pending", "Confirmed"] } }),
    ).toBe(2);

    const summary = await getDashboardSummary();
    expect(summary.upcomingTestDrives).toEqual([expect.objectContaining({ carStatus: "Sold" })]);
    expect(summary.pendingTestDrives).toBe(1);
    expect(summary.cars.Sold).toBe(1);
  });
});

describe("delete (FR-ADM-010, BR-011)", () => {
  it("hard-deletes an unlinked listing and returns its images", async () => {
    const car = await create();
    expect(await deleteCar(car.id, adminId)).toEqual({
      kind: "ok",
      value: { result: "deleted", images: [`${FOLDER}/front`] },
    });
    expect(await Car.countDocuments()).toBe(0);
  });

  it("archives a listing with leads, which keep their snapshot", async () => {
    const live = await publish(await create());
    await Enquiry.create({
      type: "vehicle",
      carId: live.id,
      carSnapshot: { title: live.title, slug: live.slug, price: live.price },
      name: "Sara Ahmed",
      phone: "+923001112233",
      message: "Is it still available?",
      source: "vehicle_detail",
    });
    expect(await deleteCar(live.id, adminId)).toEqual({
      kind: "ok",
      value: { result: "archived", alreadyArchived: false },
    });
    const stored = await getAdminCar(live.id);
    expect(stored?.status).toBe("Archived");
    expect(stored?.statusHistory.at(-1)).toMatchObject({ from: "Available", to: "Archived" });
    expect(await deleteCar(live.id, adminId)).toMatchObject({
      value: { result: "archived", alreadyArchived: true },
    });
    expect((await Enquiry.findOne().lean())?.carSnapshot?.title).toBe(live.title);
  });
});

describe("list (FR-ADM-013)", () => {
  it("searches title or stock number, filters by status and counts every status", async () => {
    await create({ ...publishable, stockNumber: "STK-100" });
    const corolla = await create({
      ...publishable,
      title: "Toyota Corolla",
      brand: "Toyota",
      model: "Corolla",
    });
    await publish(corolla);
    await create({ title: "Draft only" });

    const all = await listAdminCars({ q: "", status: "all", page: 1 });
    expect(all.meta.total).toBe(3);
    expect(all.counts).toMatchObject({ Draft: 2, Available: 1, Sold: 0 });
    expect(
      (await listAdminCars({ q: "stk-1", status: "all", page: 1 })).items.map((i) => i.title),
    ).toEqual([publishable.title]);
    expect((await listAdminCars({ q: "corolla", status: "Draft", page: 1 })).items).toEqual([]);
    expect((await listAdminCars({ q: "(", status: "all", page: 1 })).items).toEqual([]); // escaped
    const paged = await listAdminCars({ q: "", status: "all", page: 9 }, 2);
    expect(paged.meta).toEqual({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
  });
});
