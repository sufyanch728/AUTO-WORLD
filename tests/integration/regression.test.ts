import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The SRS 14.3 minimum regression scenarios, run through the real Route Handlers against
 * a real MongoDB. Only the Next.js request scope (caching, `after`, `connection`) and the
 * Auth.js session cookie are stood in for.
 */

const state = vi.hoisted(() => ({
  session: null as null | {
    user: { id: string };
    authTime: number;
    passwordVersion: number;
  },
  afterTasks: [] as Array<Promise<unknown>>,
  notifyFails: false,
}));

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  updateTag: () => {},
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
  after: (task: Promise<unknown> | (() => unknown)) => {
    state.afterTasks.push(Promise.resolve(typeof task === "function" ? task() : task));
  },
}));

vi.mock("@/auth", () => ({ auth: async () => state.session }));

vi.mock("@/lib/lead-notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/lead-notifications")>();
  const failing =
    <A extends unknown[]>(real: (...args: A) => Promise<unknown>) =>
    async (...args: A) => {
      if (state.notifyFails) throw new Error("SMTP connection refused");
      return real(...args);
    };
  return {
    ...actual,
    notifyEnquiry: failing(actual.notifyEnquiry),
    notifyTestDrive: failing(actual.notifyTestDrive),
  };
});

const { AdminUser, Car, Enquiry, RateLimitCounter, TestDriveRequest } = await import("@/models");
const enquiriesRoute = await import("@/app/api/enquiries/route");
const testDrivesRoute = await import("@/app/api/test-drives/route");
const carsRoute = await import("@/app/api/cars/route");
const carRoute = await import("@/app/api/cars/[slug]/route");
const adminCarRoute = await import("@/app/api/admin/cars/[id]/route");
const adminCarStatusRoute = await import("@/app/api/admin/cars/[id]/status/route");
const adminEnquiriesRoute = await import("@/app/api/admin/enquiries/route");
const adminEnquiryRoute = await import("@/app/api/admin/enquiries/[id]/route");
const adminTestDriveRoute = await import("@/app/api/admin/test-drives/[id]/route");
const sitemap = (await import("@/app/sitemap")).default;
const { getFeaturedCars } = await import("@/services/cars");
const { getRelatedCars } = await import("@/services/car-detail");

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  process.env.MONGODB_URI = server.getUri();
  await mongoose.connect(server.getUri(), { autoIndex: false });
  await Promise.all(
    [AdminUser, Car, Enquiry, RateLimitCounter, TestDriveRequest].map((m) => m.createIndexes()),
  );
}, 120_000);

afterAll(async () => {
  delete process.env.MONGODB_URI;
  await mongoose.disconnect();
  await server?.stop();
});

let adminId: string;
let ipCounter = 0;

beforeEach(async () => {
  await Promise.all(
    [AdminUser, Car, Enquiry, RateLimitCounter, TestDriveRequest].map((m) =>
      m.collection.deleteMany({}),
    ),
  );
  const admin = await AdminUser.create({
    name: "Owner",
    email: "owner@example.test",
    passwordHash: "x".repeat(60),
  });
  adminId = admin.id;
  state.session = null;
  state.afterTasks = [];
  state.notifyFails = false;
  ipCounter += 1;
});

const ORIGIN = "http://localhost:3000";

function request(
  path: string,
  {
    method = "GET",
    body,
    origin = ORIGIN,
  }: { method?: string; body?: unknown; origin?: string } = {},
) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: {
      host: "localhost:3000",
      origin,
      "content-type": "application/json",
      "x-forwarded-for": `10.0.0.${ipCounter}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

function signIn() {
  state.session = { user: { id: adminId }, authTime: Date.now(), passwordVersion: 0 };
}

/** Form fields a person filling the form in sends (completed in more than the minimum time). */
const human = () => ({ website: "", startedAt: Date.now() - 60_000 });

/** A valid test-drive slot: 11:00 in Karachi on a working day at least two days ahead. */
function nextSlot(): string {
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + 2);
  while (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1); // Sundays are closed
  day.setUTCHours(6, 0, 0, 0); // 11:00 UTC+5
  return day.toISOString();
}

let carN = 0;
async function insertCar(fields: Record<string, unknown> = {}) {
  carN += 1;
  const doc = {
    _id: new Types.ObjectId(),
    slug: `toyota-corolla-${carN}`,
    title: `2021 Toyota Corolla ${carN}`,
    brand: "Toyota",
    model: "Corolla",
    year: 2021,
    condition: "Used",
    bodyType: "Sedan",
    price: 5_000_000,
    mileage: 30_000,
    fuelType: "Petrol",
    transmission: "Automatic",
    description: "Well kept.",
    status: "Available",
    featured: true,
    publishedAt: new Date(),
    images: [
      {
        publicId: `cars/${carN}`,
        url: `https://res.cloudinary.com/demo/image/upload/v1/cars/${carN}.jpg`,
        alt: "",
        isPrimary: true,
        order: 0,
      },
    ],
    statusHistory: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...fields,
  };
  await Car.collection.insertOne(doc);
  return { id: doc._id.toString(), slug: doc.slug };
}

const enquiryBody = (fields: Record<string, unknown> = {}) => ({
  ...human(),
  type: "general",
  source: "contact_page",
  name: "Ali Khan",
  email: "ali@example.test",
  message: "Do you take part exchanges?",
  ...fields,
});

async function json(response: Response) {
  return { status: response.status, body: await response.json() };
}

describe("SRS 14.3 minimum regression scenarios", () => {
  it("a sold car does not accept a test-drive request from a page opened earlier", async () => {
    const car = await insertCar();
    const body = {
      ...human(),
      carId: car.id,
      name: "Sara",
      phone: "03001234567",
      requestedAt: nextSlot(),
    };

    // The visitor opened the page while the car was Available; it is sold before they send.
    await Car.updateOne({ _id: car.id }, { status: "Sold" });
    const refused = await json(
      await testDrivesRoute.POST(request("/api/test-drives", { method: "POST", body })),
    );
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("VALIDATION_ERROR");
    expect(await TestDriveRequest.countDocuments()).toBe(0);

    // Control: the same request is accepted while the car is Available.
    await Car.updateOne({ _id: car.id }, { status: "Available" });
    const accepted = await testDrivesRoute.POST(
      request("/api/test-drives", { method: "POST", body }),
    );
    expect(accepted.status).toBe(201);
  });

  it("a failed email notification leaves the enquiry and the test-drive request saved", async () => {
    state.notifyFails = true;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const enquiry = await enquiriesRoute.POST(
        request("/api/enquiries", { method: "POST", body: enquiryBody() }),
      );
      expect(enquiry.status).toBe(201);

      const car = await insertCar();
      const testDrive = await testDrivesRoute.POST(
        request("/api/test-drives", {
          method: "POST",
          body: {
            ...human(),
            carId: car.id,
            name: "Sara",
            phone: "03001234567",
            requestedAt: nextSlot(),
          },
        }),
      );
      expect(testDrive.status).toBe(201);

      await Promise.all(state.afterTasks); // the notifications run after the response
      expect(await Enquiry.countDocuments()).toBe(1);
      expect(await TestDriveRequest.countDocuments()).toBe(1);

      const logged = errors.mock.calls.map(([line]) => JSON.parse(String(line)));
      expect(logged.map((l) => l.event)).toEqual(
        expect.arrayContaining(["enquiry.notification_failed", "test_drive.notification_failed"]),
      );
      // Structured, with a request ID, and without the customer's details (SRS 13.2).
      for (const entry of logged) {
        expect(entry).toMatchObject({ level: "error", requestId: expect.any(String) });
        expect(JSON.stringify(entry)).not.toMatch(/ali@example|Ali Khan|Sara|0300/);
      }
    } finally {
      errors.mockRestore();
    }
  });

  it("a visitor cannot change vehicle or lead status by calling admin endpoints", async () => {
    const car = await insertCar();
    const { updatedAt } = (await Car.findById(car.id).lean())!;
    const statusChange = () =>
      request(`/api/admin/cars/${car.id}/status`, {
        method: "POST",
        body: { to: "Sold", expectedUpdatedAt: updatedAt.toISOString() },
      });

    const anonymous = await json(
      await adminCarStatusRoute.POST(statusChange(), params({ id: car.id })),
    );
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe("UNAUTHENTICATED");

    const anonymousDelete = await adminCarRoute.DELETE(
      request(`/api/admin/cars/${car.id}`, { method: "DELETE" }),
      params({ id: car.id }),
    );
    expect(anonymousDelete.status).toBe(401);

    // A signed-in administrator's browser tricked by another site (CSRF) is refused too.
    signIn();
    const crossSite = await adminCarStatusRoute.POST(
      request(`/api/admin/cars/${car.id}/status`, {
        method: "POST",
        origin: "https://evil.example",
        body: { to: "Sold", expectedUpdatedAt: updatedAt.toISOString() },
      }),
      params({ id: car.id }),
    );
    expect(crossSite.status).toBe(403);

    state.session = null;
    const drive = await TestDriveRequest.create({
      carId: car.id,
      carSnapshot: { title: "Car", slug: car.slug },
      name: "Sara",
      phone: "+923001234567",
      requestedAt: new Date(nextSlot()),
      timezone: "Asia/Karachi",
      status: "Pending",
    });
    const leadChange = await adminTestDriveRoute.PATCH(
      request(`/api/admin/test-drives/${drive.id}`, {
        method: "PATCH",
        body: { status: "Confirmed", expectedUpdatedAt: drive.updatedAt.toISOString() },
      }),
      params({ id: drive.id }),
    );
    expect(leadChange.status).toBe(401);

    expect((await Car.findById(car.id).lean())?.status).toBe("Available");
    expect((await TestDriveRequest.findById(drive.id).lean())?.status).toBe("Pending");
  });

  it("changing a slug never duplicates one and keeps the old URL working", async () => {
    const car = await insertCar({ slug: "honda-civic-2022" });
    const other = await insertCar({ slug: "honda-civic-oriel" });
    signIn();

    const loaded = await json(
      await adminCarRoute.GET(request(`/api/admin/cars/${car.id}`), params({ id: car.id })),
    );
    const edit = (slug: string, expectedUpdatedAt: string) => ({
      ...loaded.body.data,
      images: loaded.body.data.images.map(
        ({ publicId, alt, isPrimary }: { publicId: string; alt: string; isPrimary: boolean }) => ({
          publicId,
          alt,
          isPrimary,
        }),
      ),
      slug,
      expectedUpdatedAt,
    });

    // Taking another listing's slug is refused.
    const taken = await json(
      await adminCarRoute.PATCH(
        request(`/api/admin/cars/${car.id}`, {
          method: "PATCH",
          body: edit(other.slug, loaded.body.data.updatedAt),
        }),
        params({ id: car.id }),
      ),
    );
    expect(taken.status).toBe(409);
    expect(taken.body.error.fields.slug).toBeTruthy();

    const renamed = await adminCarRoute.PATCH(
      request(`/api/admin/cars/${car.id}`, {
        method: "PATCH",
        body: edit("honda-civic-rs", loaded.body.data.updatedAt),
      }),
      params({ id: car.id }),
    );
    expect(renamed.status).toBe(200);
    expect(await Car.countDocuments({ slug: "honda-civic-rs" })).toBe(1);

    // The old URL answers with a permanent redirect to the new one.
    const old = await carRoute.GET(
      request("/api/cars/honda-civic-2022"),
      params({ slug: "honda-civic-2022" }),
    );
    expect(old.status).toBe(308);
    expect(old.headers.get("location")).toBe("/api/cars/honda-civic-rs");
    const current = await carRoute.GET(
      request("/api/cars/honda-civic-rs"),
      params({ slug: "honda-civic-rs" }),
    );
    expect(current.status).toBe(200);

    // Another listing cannot claim the old slug while it still redirects.
    const otherLoaded = await json(
      await adminCarRoute.GET(request(`/api/admin/cars/${other.id}`), params({ id: other.id })),
    );
    const claim = await adminCarRoute.PATCH(
      request(`/api/admin/cars/${other.id}`, {
        method: "PATCH",
        body: {
          ...edit("honda-civic-2022", otherLoaded.body.data.updatedAt),
          ...{ title: otherLoaded.body.data.title },
        },
      }),
      params({ id: other.id }),
    );
    expect(claim.status).toBe(409);
  });

  it("Draft and Archived listings do not leak through search, featured, related, sitemap or detail", async () => {
    const live = await insertCar({ slug: "toyota-corolla-live" });
    const draft = await insertCar({
      slug: "toyota-corolla-draft",
      status: "Draft",
      publishedAt: null,
    });
    const archived = await insertCar({ slug: "toyota-corolla-archived", status: "Archived" });
    const hidden = [draft.slug, archived.slug];

    const search = await json(await carsRoute.GET(request("/api/cars?q=corolla")));
    expect(search.body.data.map((c: { slug: string }) => c.slug)).toEqual([live.slug]);
    expect(search.body.meta.total).toBe(1);

    const all = await json(await carsRoute.GET(request("/api/cars?brand=Toyota")));
    expect(all.body.data.map((c: { slug: string }) => c.slug)).toEqual([live.slug]);

    for (const slug of hidden) {
      const detail = await carRoute.GET(request(`/api/cars/${slug}`), params({ slug }));
      expect(detail.status).toBe(404);
    }

    expect((await getFeaturedCars(10)).map((c) => c.slug)).toEqual([live.slug]);

    const second = await insertCar({ slug: "toyota-corolla-other" });
    const related = await getRelatedCars({
      id: second.id,
      brand: "Toyota",
      bodyType: "Sedan",
      price: 5_000_000,
    });
    expect(related.map((c) => c.slug)).toEqual([live.slug]);

    const urls = (await sitemap()).map((entry) => entry.url).join(" ");
    for (const slug of hidden) expect(urls).not.toContain(slug);
    expect(urls).toContain(live.slug);
  });

  it("archiving a vehicle keeps its linked leads visible and intact", async () => {
    const car = await insertCar();
    const sent = await json(
      await enquiriesRoute.POST(
        request("/api/enquiries", {
          method: "POST",
          body: enquiryBody({ type: "vehicle", source: "vehicle_detail", carId: car.id }),
        }),
      ),
    );
    expect(sent.status).toBe(201);

    signIn();
    const removed = await json(
      await adminCarRoute.DELETE(
        request(`/api/admin/cars/${car.id}`, { method: "DELETE" }),
        params({ id: car.id }),
      ),
    );
    expect(removed.body.data).toEqual({ result: "archived" });
    expect((await Car.findById(car.id).lean())?.status).toBe("Archived");

    const list = await json(await adminEnquiriesRoute.GET(request("/api/admin/enquiries")));
    expect(list.body.data.items.map((e: { id: string }) => e.id)).toContain(sent.body.data.id);

    const detail = await json(
      await adminEnquiryRoute.GET(
        request(`/api/admin/enquiries/${sent.body.data.id}`),
        params({ id: sent.body.data.id }),
      ),
    );
    expect(detail.status).toBe(200);
    expect(JSON.stringify(detail.body.data)).toContain(car.slug);
  });

  it("a double-clicked submit creates one record", async () => {
    const body = enquiryBody();
    const [first, second] = await Promise.all([
      enquiriesRoute.POST(request("/api/enquiries", { method: "POST", body })),
      enquiriesRoute.POST(request("/api/enquiries", { method: "POST", body })),
    ]);
    const a = await json(first);
    const b = await json(second);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.data.id).toBe(b.body.data.id);
    expect(await Enquiry.countDocuments()).toBe(1);

    const car = await insertCar();
    const drive = {
      ...human(),
      carId: car.id,
      name: "Sara",
      phone: "03001234567",
      requestedAt: nextSlot(),
    };
    const drives = await Promise.all(
      [1, 2, 3].map(() =>
        testDrivesRoute.POST(request("/api/test-drives", { method: "POST", body: drive })),
      ),
    );
    const ids = await Promise.all(drives.map(async (r) => (await json(r)).body.data.id));
    expect(new Set(ids).size).toBe(1);
    expect(await TestDriveRequest.countDocuments()).toBe(1);

    // Duplicates send no second notification: only the first save schedules one.
    expect(state.afterTasks).toHaveLength(2);
  });

  it("a deactivated administrator's existing session stops working on the next request", async () => {
    signIn();
    expect((await adminEnquiriesRoute.GET(request("/api/admin/enquiries"))).status).toBe(200);

    await AdminUser.updateOne({ _id: adminId }, { isActive: false });
    const next = await json(await adminEnquiriesRoute.GET(request("/api/admin/enquiries")));
    expect(next.status).toBe(401);
    expect(next.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("health check (SRS 13.2)", () => {
  it("reports 200 with a reachable database and 503 without one, revealing nothing else", async () => {
    const { GET } = await import("@/app/api/health/route");
    const ok = await GET();
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ status: "ok" });

    const uri = process.env.MONGODB_URI;
    delete process.env.MONGODB_URI;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const down = await GET();
      expect(down.status).toBe(503);
      expect(await down.json()).toEqual({ status: "unavailable" });
    } finally {
      process.env.MONGODB_URI = uri;
      errors.mockRestore();
    }
  });
});
