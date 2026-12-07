import { describe, expect, it } from "vitest";
import { BCRYPT_COST, hashPassword, needsRehash, verifyPassword } from "@/lib/passwords";
import {
  hasSessionCookie,
  isSessionValid,
  loginHref,
  safeAdminPath,
  sessionMaxAgeSeconds,
} from "@/lib/session-config";
import { passwordChangeSchema, passwordSchema, signInSchema } from "@/validations/admin";

describe("session settings (FR-AUTH-006)", () => {
  it("defaults to 8 hours and accepts 1 to 72", () => {
    expect(sessionMaxAgeSeconds(undefined)).toBe(8 * 3600);
    expect(sessionMaxAgeSeconds("12")).toBe(12 * 3600);
    expect(sessionMaxAgeSeconds("0")).toBe(8 * 3600);
    expect(sessionMaxAgeSeconds("100")).toBe(8 * 3600);
    expect(sessionMaxAgeSeconds("abc")).toBe(8 * 3600);
  });

  it("only redirects to admin paths after sign-in", () => {
    expect(safeAdminPath("/admin/account")).toBe("/admin/account");
    expect(safeAdminPath("/admin/cars?status=Draft")).toBe("/admin/cars?status=Draft");
    for (const bad of [
      "//evil.test",
      "https://evil.test/admin",
      "/cars",
      "/admin/login",
      "/administrator",
      "/admin\\evil",
      null,
    ]) {
      expect(safeAdminPath(bad)).toBe("/admin");
    }
    expect(loginHref("/admin/account")).toBe("/admin/login?from=%2Fadmin%2Faccount");
    expect(loginHref("/admin", "changed")).toBe("/admin/login?reason=changed");
  });

  it("recognises Auth.js session cookies, including chunked and secure ones", () => {
    expect(hasSessionCookie(["authjs.session-token"])).toBe(true);
    expect(hasSessionCookie(["__Secure-authjs.session-token.0"])).toBe(true);
    expect(hasSessionCookie(["authjs.csrf-token", "cd.other"])).toBe(false);
  });
});

describe("session validity (FR-AUTH-004, 005, 010, SRS 8.3.3)", () => {
  const now = 1_800_000_000_000;
  const session = { user: { id: "a" }, authTime: now - 3600_000, passwordVersion: 0 };
  const account = { isActive: true, passwordChangedAt: null };

  it("accepts an active account within the session lifetime", () => {
    expect(isSessionValid(session, account, now, 8 * 3600)).toBe(true);
  });

  it("refuses inactive accounts, expired sessions and changed passwords", () => {
    expect(isSessionValid(session, { ...account, isActive: false }, now, 8 * 3600)).toBe(false);
    expect(isSessionValid(session, null, now, 8 * 3600)).toBe(false);
    expect(
      isSessionValid({ ...session, authTime: now - 9 * 3600_000 }, account, now, 8 * 3600),
    ).toBe(false);
    expect(isSessionValid({ ...session, authTime: undefined }, account, now, 8 * 3600)).toBe(false);
    expect(
      isSessionValid(
        session,
        { ...account, passwordChangedAt: new Date(now - 60_000) },
        now,
        8 * 3600,
      ),
    ).toBe(false);
    const changedAt = new Date(now - 60_000);
    expect(
      isSessionValid(
        { ...session, passwordVersion: changedAt.getTime() },
        { ...account, passwordChangedAt: changedAt },
        now,
        8 * 3600,
      ),
    ).toBe(true);
    expect(isSessionValid(null, account, now, 8 * 3600)).toBe(false);
  });
});

describe("passwords (FR-AUTH-003)", () => {
  it("hashes with bcrypt cost 12 and verifies", async () => {
    const hash = await hashPassword("a long enough password");
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(BCRYPT_COST).toBeGreaterThanOrEqual(12);
    expect(await verifyPassword("a long enough password", hash)).toBe(true);
    expect(await verifyPassword("a long enough passworD", hash)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
    expect(needsRehash(hash)).toBe(false);
    expect(needsRehash("$2b$10$abcdefghijklmnopqrstuuJ1lZ0zUjvxwCbHkqfKXQK3t0p3Rc6zu")).toBe(true);
  }, 20_000);

  it("requires 12 characters and at most bcrypt's 72 bytes", () => {
    expect(passwordSchema.safeParse("elevenchars").success).toBe(false);
    expect(passwordSchema.safeParse("twelve chars").success).toBe(true);
    expect(passwordSchema.safeParse("x".repeat(72)).success).toBe(true);
    expect(passwordSchema.safeParse("x".repeat(73)).success).toBe(false);
    expect(passwordSchema.safeParse("é".repeat(37)).success).toBe(false); // 74 bytes
  });

  it("validates sign-in and password-change input", () => {
    expect(signInSchema.parse({ email: " Owner@Example.TEST ", password: "x" }).email).toBe(
      "owner@example.test",
    );
    const change = passwordChangeSchema.safeParse({
      currentPassword: "old password 123",
      newPassword: "old password 123",
      confirmPassword: "different!!",
    });
    expect(change.success).toBe(false);
    const paths = change.success ? [] : change.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["newPassword", "confirmPassword"]));
  });
});
