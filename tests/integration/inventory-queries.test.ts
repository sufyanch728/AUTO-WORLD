import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Car } from "@/models";
import { relatedCarsPipeline } from "@/services/car-detail";
import { inventoryPipeline } from "@/services/inventory";
import { parseInventoryQuery } from "@/validations/inventory";

/** Inventory search and related vehicles against a real MongoDB (FR-CAT, FR-DETAIL-006). */

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(server.getUri(), { autoIndex: false });
  await Car.createIndexes(); // the text index is needed for keyword search
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await server?.stop();
});

beforeEach(async () => {
  await Car.collection.deleteMany({});
});

let n = 0;
function car(fields: Record<string, unknown>) {
  n += 1;
  return {
    _id: new Types.ObjectId(),
    slug: `car-${n}`,
    title: `Car ${n}`,
    brand: "Toyota",
    bodyType: "Sedan",
    status: "Available",
    publishedAt: new Date(Date.now() - n * 1000),
    images: [],
    ...fields,
  };
}

async function search(raw: Record<string, string | string[]>, showSold = false) {
  const [result] = await Car.aggregate(inventoryPipeline(parseInventoryQuery(raw), showSold));
  return {
    titles: (result.results as Array<{ title: string }>).map((r) => r.title),
    total: (result.total[0]?.n as number | undefined) ?? 0,
  };
}

describe("inventory search", () => {
  beforeEach(async () => {
    await Car.collection.insertMany([
      car({
        title: "Toyota Corolla",
        model: "Corolla",
        price: 20_000,
        mileage: 40_000,
        fuelType: "Petrol",
      }),
      car({ title: "Toyota Yaris Hybrid", model: "Yaris", price: 15_000, fuelType: "Hybrid" }),
      car({ title: "Kia Sportage", brand: "Kia", bodyType: "SUV", price: 25_000, mileage: null }),
      car({ title: "BMW 3 Series", brand: "BMW", price: 40_000, status: "Sold" }),
      car({ title: "Draft car", status: "Draft" }),
      car({ title: "Reserved Kia", brand: "Kia", price: 18_000, status: "Reserved" }),
    ]);
  });

  it("returns only public listings, Sold only when shown and always last", async () => {
    expect((await search({})).total).toBe(4);
    const withSold = await search({ sort: "price_desc" }, true);
    expect(withSold.total).toBe(5);
    expect(withSold.titles.at(-1)).toBe("BMW 3 Series");
  });

  it("requires every keyword word to match", async () => {
    expect((await search({ q: "toyota corolla" })).titles).toEqual(["Toyota Corolla"]);
    expect((await search({ q: "TOYOTA" })).total).toBe(2);
    expect((await search({ q: "toyota sportage" })).total).toBe(0);
  });

  it("combines filters and treats missing mileage as within the limit", async () => {
    expect((await search({ brand: "Kia" })).total).toBe(2);
    expect((await search({ body: "suv", maxPrice: "30000" })).titles).toEqual(["Kia Sportage"]);
    expect(
      (await search({ maxMileage: "10000", brand: "Kia", status: "Available" })).titles,
    ).toEqual(["Kia Sportage"]);
  });

  it("sorts by price and paginates with an accurate total", async () => {
    expect((await search({ sort: "price_asc" })).titles).toEqual([
      "Toyota Yaris Hybrid",
      "Reserved Kia",
      "Toyota Corolla",
      "Kia Sportage",
    ]);
    const page2 = await search({ sort: "price_asc", perPage: "3", page: "2" });
    expect(page2).toEqual({ titles: ["Kia Sportage"], total: 4 });
  });
});

describe("related vehicles (FR-DETAIL-006)", () => {
  it("excludes the current, Sold and unrelated listings and prefers a close price", async () => {
    const current = car({ title: "current", bodyType: "SUV", brand: "Kia", price: 20_000 });
    await Car.collection.insertMany([
      current,
      car({ title: "same body, far price", bodyType: "SUV", brand: "Honda", price: 60_000 }),
      car({ title: "same body, close price", bodyType: "SUV", brand: "Honda", price: 22_000 }),
      car({ title: "same brand and body, close", bodyType: "SUV", brand: "Kia", price: 19_000 }),
      car({ title: "sold", bodyType: "SUV", brand: "Kia", status: "Sold", price: 20_000 }),
      car({ title: "unrelated", bodyType: "Sedan", brand: "BMW", price: 20_000 }),
    ]);
    const pipeline = relatedCarsPipeline({
      id: current._id.toString(),
      brand: "Kia",
      bodyType: "SUV",
      price: 20_000,
    });
    const docs = await Car.aggregate(pipeline!);
    expect(docs.map((d) => d.title)).toEqual([
      "same brand and body, close",
      "same body, close price",
      "same body, far price",
    ]);
  });

  it("returns no pipeline without anything to relate on", () => {
    expect(relatedCarsPipeline({ id: new Types.ObjectId().toString() })).toBeNull();
    expect(relatedCarsPipeline({ id: "bad", brand: "Kia" })).toBeNull();
  });
});
