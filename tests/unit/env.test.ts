import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/lib/env";

const valid = {
  MONGODB_URI: "mongodb://localhost:27017/test",
  AUTH_SECRET: "x".repeat(32),
  CLOUDINARY_CLOUD_NAME: "demo",
  CLOUDINARY_API_KEY: "key",
  CLOUDINARY_API_SECRET: "secret",
};

describe("server environment", () => {
  it("applies defaults for optional values", () => {
    const env = parseServerEnv(valid);
    expect(env.ADMIN_SESSION_MAX_AGE_HOURS).toBe(8);
    expect(env.EMAIL_SERVER).toBeUndefined();
    expect(env.CLOUDINARY_UPLOAD_FOLDER).toBe("car-dealership/cars");
  });

  it("treats empty optional strings as unset", () => {
    const env = parseServerEnv({ ...valid, EMAIL_SERVER: "", AUTH_URL: "" });
    expect(env.EMAIL_SERVER).toBeUndefined();
    expect(env.AUTH_URL).toBeUndefined();
  });

  it("names missing variables without printing secret values", () => {
    const run = () => parseServerEnv({ ...valid, AUTH_SECRET: "short-secret-value" });
    expect(run).toThrow(/AUTH_SECRET/);
    expect(run).not.toThrow(/short-secret-value/);
  });
});
