import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Car } from "@/models";
import {
  featuredCarsPipeline,
  inventoryFacetsPipeline,
  toInventoryFacets,
  toPublicSummary,
  type FacetsAggregate,
} from "@/services/cars";

/** Home page queries against a real MongoDB (FR-HOME-004, 006, 008). */

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(server.getUri(), { autoIndex: false });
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
    slug: `car-${n}`,
    title: `Car ${n}`,
    brand: "Toyota",
    bodyType: "Sedan",
    status: "Available",
    images: [{ publicId: `p${n}`, url: `https://x/${n}.jpg`, alt: "", isPrimary: true, order: 0 }],
    ...fields,
  };
}

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

/** Raw inserts: these tests exercise read queries, not model validation. */
async function insert(docs: Record<string, unknown> | Array<Record<string, unknown>>) {
  await Car.collection.insertMany(Array.isArray(docs) ? docs : [docs]);
}

async function featured(limit: number) {
  const docs = await Car.aggregate(featuredCarsPipeline(limit));
  return docs.map((d) => d.title as string);
}

describe("featured cars (FR-HOME-004)", () => {
  it("shows only featured Available or Reserved listings", async () => {
    await insert([
      car({ title: "available", featured: true }),
      car({ title: "reserved", featured: true, status: "Reserved" }),
      car({ title: "sold", featured: true, status: "Sold" }),
      car({ title: "draft", featured: true, status: "Draft" }),
      car({ title: "archived", featured: true, status: "Archived" }),
      car({ title: "not featured" }),
    ]);
    expect((await featured(6)).sort()).toEqual(["available", "reserved"]);
  });

  it("orders by featured order (unset last), then newest published, within the limit", async () => {
    await insert([
      car({ title: "no order, newest", featured: true, publishedAt: daysAgo(1) }),
      car({ title: "no order, older", featured: true, publishedAt: daysAgo(9) }),
      car({ title: "order 2", featured: true, featuredOrder: 2, publishedAt: daysAgo(5) }),
      car({ title: "order 1", featured: true, featuredOrder: 1, publishedAt: daysAgo(30) }),
    ]);
    expect(await featured(6)).toEqual([
      "order 1",
      "order 2",
      "no order, newest",
      "no order, older",
    ]);
    expect(await featured(2)).toEqual(["order 1", "order 2"]);
  });

  it("returns only public fields", async () => {
    await insert(car({ featured: true, stockNumber: "INTERNAL-9" }));
    const [doc] = await Car.aggregate(featuredCarsPipeline(6));
    const summary = toPublicSummary(doc);
    expect(summary).not.toHaveProperty("stockNumber");
    expect(summary).not.toHaveProperty("statusHistory");
    expect(summary.image).toEqual({ url: expect.stringMatching(/^https:/), alt: summary.title });
  });
});

describe("inventory facets (FR-HOME-006)", () => {
  async function facets(showSold: boolean) {
    const [result] = await Car.aggregate<FacetsAggregate>(inventoryFacetsPipeline(showSold));
    return toInventoryFacets(result);
  }

  it("counts brands and body types in public-eligible inventory only", async () => {
    await insert([
      car({ brand: "Toyota", bodyType: "Sedan" }),
      car({ brand: "Toyota", bodyType: "SUV", status: "Reserved" }),
      car({ brand: "Honda", bodyType: "Sedan" }),
      car({ brand: "BMW", bodyType: "Coupe", status: "Sold" }),
      car({ brand: "Kia", bodyType: "SUV", status: "Draft" }),
      car({ brand: "MG", bodyType: undefined }),
    ]);

    const hidden = await facets(false);
    expect(hidden.total).toBe(4);
    expect(hidden.brands).toEqual([
      { value: "Toyota", count: 2 },
      { value: "Honda", count: 1 },
      { value: "MG", count: 1 },
    ]);
    expect(hidden.bodyTypes).toEqual([
      { value: "Sedan", count: 2 },
      { value: "SUV", count: 1 },
    ]);

    const shown = await facets(true);
    expect(shown.total).toBe(5);
    expect(shown.brands.map((b) => b.value)).toContain("BMW");
  });

  it("is empty when nothing is public", async () => {
    await insert(car({ status: "Draft" }));
    expect(await facets(false)).toEqual({ total: 0, brands: [], bodyTypes: [] });
  });
});
