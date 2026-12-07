import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { hashPassword } from "@/lib/passwords";
import { isRateLimited, rateLimit } from "@/lib/rate-limit";
import { AdminUser, RateLimitCounter } from "@/models";
import { verifyAdminCredentials } from "@/services/admin-auth";

/** Administrator sign-in against a real MongoDB (FR-AUTH-002, 003, 009, AC-024). */

let server: MongoMemoryServer;
const PASSWORD = "correct horse battery 42";

beforeAll(async () => {
  server = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  process.env.MONGODB_URI = server.getUri();
  await mongoose.connect(server.getUri(), { autoIndex: false });
  await Promise.all([AdminUser.createIndexes(), RateLimitCounter.createIndexes()]);
}, 120_000);

afterAll(async () => {
  delete process.env.MONGODB_URI;
  await mongoose.disconnect();
  await server?.stop();
});

let hash: string;
beforeEach(async () => {
  await Promise.all([
    AdminUser.collection.deleteMany({}),
    RateLimitCounter.collection.deleteMany({}),
  ]);
  hash ??= await hashPassword(PASSWORD);
  await AdminUser.create([
    { name: "Owner", email: "owner@example.test", passwordHash: hash },
    { name: "Former", email: "former@example.test", passwordHash: hash, isActive: false },
  ]);
}, 30_000);

describe("credential check", () => {
  it("signs in an active administrator and records the time", async () => {
    const result = await verifyAdminCredentials(
      { email: "Owner@Example.test", password: PASSWORD },
      "1.1.1.1",
    );
    expect(result).toMatchObject({
      kind: "ok",
      admin: { name: "Owner", email: "owner@example.test", passwordVersion: 0 },
    });
    expect(
      (await AdminUser.findOne({ email: "owner@example.test" }).lean())?.lastLoginAt,
    ).toBeInstanceOf(Date);
  });

  it("gives the same answer for a wrong password, unknown email, inactive account or bad input", async () => {
    for (const creds of [
      { email: "owner@example.test", password: "wrong password!" },
      { email: "nobody@example.test", password: PASSWORD },
      { email: "former@example.test", password: PASSWORD },
      { email: "not-an-email", password: PASSWORD },
      { email: { $ne: null }, password: PASSWORD }, // operator injection is just invalid input
    ]) {
      expect(await verifyAdminCredentials(creds, "2.2.2.2")).toEqual({ kind: "invalid" });
    }
  }, 30_000);

  it("blocks after 5 failures per IP and email, even with the right password", async () => {
    for (let i = 0; i < 5; i++) {
      expect(
        (
          await verifyAdminCredentials(
            { email: "owner@example.test", password: "nope nope" },
            "3.3.3.3",
          )
        ).kind,
      ).toBe("invalid");
    }
    expect(
      (await verifyAdminCredentials({ email: "owner@example.test", password: PASSWORD }, "3.3.3.3"))
        .kind,
    ).toBe("rate_limited");
    // Another address is unaffected; successful sign-ins do not count.
    expect(
      (await verifyAdminCredentials({ email: "owner@example.test", password: PASSWORD }, "4.4.4.4"))
        .kind,
    ).toBe("ok");
  }, 30_000);

  it("upgrades a hash made with a lower cost on the next sign-in", async () => {
    await AdminUser.updateOne(
      { email: "owner@example.test" },
      { $set: { passwordHash: await bcrypt.hash(PASSWORD, 10) } },
    );
    expect(
      (await verifyAdminCredentials({ email: "owner@example.test", password: PASSWORD }, "5.5.5.5"))
        .kind,
    ).toBe("ok");
    const stored = await AdminUser.findOne({ email: "owner@example.test" })
      .select("+passwordHash")
      .lean();
    expect(bcrypt.getRounds(stored!.passwordHash)).toBe(12);
  }, 30_000);

  it("never returns the password hash in JSON", async () => {
    const doc = await AdminUser.findOne({ email: "owner@example.test" }).select("+passwordHash");
    expect(JSON.stringify(doc)).not.toContain("passwordHash");
  });
});

describe("rate-limit peek", () => {
  it("reports a limit without counting the check", async () => {
    const rule = { limit: 2, windowSeconds: 600 };
    expect(await isRateLimited("peek", "x", rule)).toBe(false);
    await rateLimit("peek", "x", rule);
    expect(await isRateLimited("peek", "x", rule)).toBe(false);
    await rateLimit("peek", "x", rule);
    expect(await isRateLimited("peek", "x", rule)).toBe(true);
  });
});
