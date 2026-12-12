import { describe, expect, it } from "vitest";
import { createUploadSignature } from "@/lib/cloudinary";
import { isLocalUpload, sniffImageFormat, sniffVideoFormat } from "@/lib/local-uploads";
import { getUploadBackend } from "@/lib/uploads";
import { imageUrlSchema, optionalVideoUrlSchema } from "@/validations/common";

const bytes = (...parts: Array<number[] | string>) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );

describe("development image uploads", () => {
  it("recognises image formats by their first bytes, not their name", () => {
    expect(sniffImageFormat(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(sniffImageFormat(bytes([0x89], "PNG", [0x0d, 0x0a]))).toBe("png");
    expect(sniffImageFormat(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("webp");
    expect(sniffImageFormat(bytes([0, 0, 0, 0x1c], "ftypavif"))).toBe("avif");
    expect(sniffImageFormat(bytes("<svg xmlns="))).toBeNull();
    expect(sniffImageFormat(bytes("GIF89a"))).toBeNull();
  });

  it("accepts only its own identifiers", () => {
    expect(isLocalUpload("local/cars/0f8fad5b-d9cb-469f-a165-70867728950e")).toBe(true);
    expect(isLocalUpload("local/cars/../../.env")).toBe(false);
    expect(isLocalUpload("car-dealership/cars/abc")).toBe(false);
  });

  it("is used only in development and only without Cloudinary", () => {
    const cloudinary = {
      CLOUDINARY_CLOUD_NAME: "c",
      CLOUDINARY_API_KEY: "k",
      CLOUDINARY_API_SECRET: "s",
    };
    expect(getUploadBackend({ NODE_ENV: "development" })?.kind).toBe("local");
    expect(getUploadBackend({ NODE_ENV: "development", ...cloudinary })?.kind).toBe("cloudinary");
    expect(getUploadBackend({ NODE_ENV: "production" })).toBeNull();
    expect(getUploadBackend({ NODE_ENV: "production", ...cloudinary })?.kind).toBe("cloudinary");
  });

  it("stores https URLs or paths to the site's own image folders only", () => {
    for (const ok of [
      "https://res.cloudinary.com/demo/image/upload/v1/a.jpg",
      "/uploads/cars/0f8fad5b-d9cb-469f-a165-70867728950e.jpg",
      "/images/seed/neon.svg",
    ]) {
      expect(imageUrlSchema.safeParse(ok).success, ok).toBe(true);
    }
    for (const bad of [
      "http://example.com/a.jpg",
      "javascript:alert(1)",
      "/uploads/../../secret",
      "//evil.example/a.jpg",
      "/api/admin/cars",
    ]) {
      expect(imageUrlSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("recognises MP4 and WebM videos, and does not mistake AVIF images for MP4", () => {
    expect(sniffVideoFormat(bytes([0, 0, 0, 0x20], "ftypisom"))).toBe("mp4");
    expect(sniffVideoFormat(bytes([0, 0, 0, 0x18], "ftypmp42"))).toBe("mp4");
    expect(sniffVideoFormat(bytes([0x1a, 0x45, 0xdf, 0xa3]))).toBe("webm");
    expect(sniffVideoFormat(bytes([0, 0, 0, 0x1c], "ftypavif"))).toBeNull();
    expect(sniffVideoFormat(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
  });

  it("accepts a hero video as an https link, an uploaded file, or none", () => {
    for (const ok of [
      "",
      "https://res.cloudinary.com/demo/video/upload/v1/hero.mp4",
      "/uploads/videos/0f8fad5b-d9cb-469f-a165-70867728950e.mp4",
    ]) {
      expect(optionalVideoUrlSchema.safeParse(ok).success, ok).toBe(true);
    }
    for (const bad of [
      "http://example.com/a.mp4",
      "/uploads/videos/../x.mp4",
      "/uploads/cars/a.jpg",
    ]) {
      expect(optionalVideoUrlSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("signs video uploads for Cloudinary's video endpoint", () => {
    const config = { cloudName: "demo", apiKey: "k", apiSecret: "s", folder: "site" };
    const video = createUploadSignature(config, 0, "video");
    expect(video.uploadUrl).toBe("https://api.cloudinary.com/v1_1/demo/video/upload");
    expect(video.allowedFormats).toBe("mp4,webm");
    expect(video.maxBytes).toBe(50 * 1024 * 1024);
    expect(createUploadSignature(config, 0).uploadUrl).toContain("/image/upload");
  });
});
