import { describe, expect, it } from "vitest";
import {
  createUploadSignature,
  getCloudinaryConfig,
  imageProblem,
  isInUploadFolder,
  signParams,
} from "@/lib/cloudinary";
import { cloudinaryUrl } from "@/lib/cloudinary-url";
import {
  adminCarListQuerySchema,
  adminCarSchema,
  adminCarUpdateSchema,
  carStatusChangeSchema,
} from "@/validations/car";

describe("Cloudinary signing (FR-ADM-006, AC-011)", () => {
  it("matches Cloudinary's documented example signature", () => {
    // https://cloudinary.com/documentation/authentication_signatures
    expect(
      signParams(
        {
          eager: "w_400,h_300,c_pad|w_260,h_200,c_crop",
          public_id: "sample_image",
          timestamp: 1315060510,
        },
        "abcd",
      ),
    ).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("signs the folder, formats and timestamp without exposing the secret", () => {
    const config = {
      cloudName: "demo",
      apiKey: "123",
      apiSecret: "shh-secret",
      folder: "site/cars",
    };
    const sig = createUploadSignature(config, 1_700_000_000_123);
    expect(sig).toMatchObject({
      timestamp: 1_700_000_000,
      folder: "site/cars",
      allowedFormats: "jpg,jpeg,png,webp,avif",
      uploadUrl: "https://api.cloudinary.com/v1_1/demo/image/upload",
      maxBytes: 10 * 1024 * 1024,
    });
    expect(sig.signature).toBe(
      signParams(
        { allowed_formats: sig.allowedFormats, folder: "site/cars", timestamp: 1_700_000_000 },
        "shh-secret",
      ),
    );
    expect(JSON.stringify(sig)).not.toContain("shh-secret");
  });

  it("is unavailable until every credential is set", () => {
    expect(getCloudinaryConfig({})).toBeNull();
    expect(getCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: "x", CLOUDINARY_API_KEY: "y" })).toBeNull();
    expect(
      getCloudinaryConfig({
        CLOUDINARY_CLOUD_NAME: "x",
        CLOUDINARY_API_KEY: "y",
        CLOUDINARY_API_SECRET: "z",
        CLOUDINARY_UPLOAD_FOLDER: "/a/b/",
      }),
    ).toMatchObject({ folder: "a/b" });
  });

  it("accepts only images in this site's folder", () => {
    expect(isInUploadFolder("site/cars/abc_123", "site/cars")).toBe(true);
    expect(isInUploadFolder("site/cars/sub/abc", "site/cars")).toBe(true);
    expect(isInUploadFolder("other/abc", "site/cars")).toBe(false);
    expect(isInUploadFolder("site/carsX/abc", "site/cars")).toBe(false);
    expect(isInUploadFolder("site/cars/../x", "site/cars")).toBe(false);
  });

  it("enforces BR-016 formats and size", () => {
    expect(imageProblem({ format: "JPG", bytes: 1000 })).toBeNull();
    expect(imageProblem({ format: "gif", bytes: 1000 })).toMatch(/JPEG/);
    expect(imageProblem({ format: "webp", bytes: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
  });

  it("builds responsive delivery URLs for thumbnails", () => {
    expect(cloudinaryUrl("https://res.cloudinary.com/demo/image/upload/v1/a.jpg", 320)).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_320,c_limit/v1/a.jpg",
    );
    expect(cloudinaryUrl("/images/seed/a.svg", 320)).toBeNull();
  });
});

describe("admin listing input (FR-ADM-003, 004, 014)", () => {
  it("saves a draft with only a title; blanks clear fields", () => {
    const r = adminCarSchema.parse({ title: "  Draft car ", brand: "", price: null, year: 2020 });
    expect(r).toMatchObject({ title: "Draft car", brand: null, price: null, year: 2020 });
    expect(r.features).toEqual([]);
    expect(r.images).toEqual([]);
  });

  it("explains invalid values in plain words", () => {
    const r = adminCarSchema.safeParse({
      title: "ab",
      price: "12,000",
      year: 1800,
      seats: 30,
      seo: { metaTitle: "x".repeat(71) },
    });
    expect(r.success).toBe(false);
    const messages = Object.fromEntries(r.error!.issues.map((i) => [i.path.join("."), i.message]));
    expect(messages).toMatchObject({
      title: "Enter a title of at least 3 characters",
      price: "Enter a price",
      year: "Year must be 1900 or later",
      seats: "At most 15 seats",
      "seo.metaTitle": "Use at most 70 characters",
    });
  });

  it("rejects engine capacity for electric cars and duplicate images", () => {
    expect(
      adminCarSchema.safeParse({ title: "EV car", fuelType: "Electric", engineCapacityCc: 1500 })
        .success,
    ).toBe(false);
    expect(
      adminCarSchema.safeParse({
        title: "Car",
        images: [{ publicId: "a" }, { publicId: "a" }],
      }).success,
    ).toBe(false);
  });

  it("requires the last-read updatedAt on edits and status changes", () => {
    expect(adminCarUpdateSchema.safeParse({ title: "Car" }).success).toBe(false);
    expect(
      adminCarUpdateSchema.safeParse({
        title: "Car",
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      }).success,
    ).toBe(true);
    expect(carStatusChangeSchema.safeParse({ to: "Sold" }).success).toBe(false);
    expect(
      carStatusChangeSchema.safeParse({ to: "Gone", expectedUpdatedAt: "2026-01-01T00:00:00Z" })
        .success,
    ).toBe(false);
  });

  it("parses list queries leniently", () => {
    expect(adminCarListQuerySchema.parse({})).toEqual({ q: "", status: "all", page: 1 });
    expect(adminCarListQuerySchema.parse({ q: " civic ", status: "Draft", page: "3" })).toEqual({
      q: "civic",
      status: "Draft",
      page: 3,
    });
    expect(adminCarListQuerySchema.parse({ status: "bogus", page: "-1" })).toEqual({
      q: "",
      status: "all",
      page: 1,
    });
  });
});
