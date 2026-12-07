import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { backupDatabase, restoreDatabase } from "../../scripts/lib/backup";

/** Backup and restore round trip (SRS 15.3 "test backup restore"). */

let server: MongoMemoryServer;
let dir: string;

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(`${server.getUri()}source`);
  dir = await mkdtemp(join(tmpdir(), "backup-test-"));
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await server?.stop();
  await rm(dir, { recursive: true, force: true });
});

const carId = new Types.ObjectId();
const createdAt = new Date("2026-11-30T09:15:00.123Z");

describe("db:backup and db:restore", () => {
  it("restores documents exactly, with ObjectIds, dates and nesting intact", async () => {
    const db = mongoose.connection.db!;
    await db.collection("cars").insertMany(
      Array.from({ length: 1203 }, (_, i) => ({
        _id: i === 0 ? carId : new Types.ObjectId(),
        slug: `car-${i}`,
        price: 5_000_000 + i,
        images: [{ publicId: `cars/${i}`, isPrimary: true }],
        createdAt,
      })),
    );
    await db.collection("enquiries").insertOne({ carId, message: "Still available?", createdAt });
    await db.collection("rateLimits").insertOne({ _id: "form:1.2.3.4" as never, count: 3 });

    const manifest = await backupDatabase(db, join(dir, "b1"));
    expect(manifest.collections).toEqual({ cars: 1203, enquiries: 1 }); // counters are skipped
    expect(await readFile(join(dir, "b1", "cars.jsonl"), "utf8")).toContain('"$oid"');

    const target = mongoose.connection.useDb("restored");
    expect(await restoreDatabase(target.db!, join(dir, "b1"))).toEqual({
      cars: 1203,
      enquiries: 1,
    });

    const car = await target.db!.collection("cars").findOne({ _id: carId });
    expect(car?._id).toBeInstanceOf(Types.ObjectId);
    expect(car?.createdAt).toEqual(createdAt);
    expect(car?.images).toEqual([{ publicId: "cars/0", isPrimary: true }]);
    const enquiry = await target.db!.collection("enquiries").findOne({});
    expect(enquiry?.carId).toEqual(carId);
  });

  it("refuses to restore over existing data unless asked to replace it", async () => {
    const target = mongoose.connection.useDb("restored");
    await expect(restoreDatabase(target.db!, join(dir, "b1"))).rejects.toThrow(
      /already holds data/,
    );
    await target.db!.collection("cars").insertOne({ slug: "extra" });
    await restoreDatabase(target.db!, join(dir, "b1"), { drop: true });
    expect(await target.db!.collection("cars").countDocuments()).toBe(1203);
  });

  it("refuses a non-empty backup folder and a folder that is not a backup", async () => {
    const db = mongoose.connection.db!;
    await expect(backupDatabase(db, join(dir, "b1"))).rejects.toThrow(/not empty/);
    await expect(restoreDatabase(db, dir)).rejects.toThrow();
  });
});
