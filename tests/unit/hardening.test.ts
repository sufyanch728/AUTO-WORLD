import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, isAllowedMapEmbed, isIndexingAllowed } from "@/config/security";
import { formatLogEntry, scrub } from "@/lib/logger";
import { settingsUpdateSchema } from "@/validations/site-settings";
import { adminFieldErrors } from "@/lib/admin-api";

/** Phase 10 hardening: CSP, indexing, map embeds and structured logs (SRS 11.2, 13.2, 15.1). */

function directives(policy: string) {
  return Object.fromEntries(
    policy.split("; ").map((d) => {
      const [name, ...values] = d.split(" ");
      return [name, values];
    }),
  );
}

describe("Content-Security-Policy (SRS 11.2)", () => {
  it("limits scripts, frames and connections to known origins", () => {
    const csp = directives(contentSecurityPolicy({ dev: false }));
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["script-src"]).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
    ]);
    expect(csp["img-src"]).toContain("https://res.cloudinary.com");
    expect(csp["connect-src"]).toContain("https://api.cloudinary.com");
    expect(csp["frame-src"]).toContain("https://challenges.cloudflare.com");
    expect(csp["frame-src"]).toContain("https://www.google.com/maps/");
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(csp["form-action"]).toEqual(["'self'"]);
    expect(csp["upgrade-insecure-requests"]).toEqual([]);
  });

  it("allows eval and plain http only in development", () => {
    const dev = contentSecurityPolicy({ dev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).not.toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy({ dev: false })).not.toContain("'unsafe-eval'");
  });
});

describe("map embeds", () => {
  it("accepts the embed links of supported providers only", () => {
    expect(isAllowedMapEmbed("https://www.google.com/maps/embed?pb=!1m18!1m12")).toBe(true);
    expect(isAllowedMapEmbed("https://maps.google.com/maps?q=Lahore&output=embed")).toBe(true);
    expect(
      isAllowedMapEmbed("https://www.openstreetmap.org/export/embed.html?bbox=74.3,31.5"),
    ).toBe(true);
    expect(isAllowedMapEmbed("https://www.bing.com/maps/embed?h=400&cp=31.5~74.3")).toBe(true);

    expect(isAllowedMapEmbed("http://www.google.com/maps/embed?pb=1")).toBe(false);
    expect(isAllowedMapEmbed("https://www.google.com/search?q=maps")).toBe(false);
    expect(isAllowedMapEmbed("https://www.google.com.evil.example/maps/embed")).toBe(false);
    expect(isAllowedMapEmbed("https://user:pw@www.google.com/maps/embed")).toBe(false);
    expect(isAllowedMapEmbed("https://www.openstreetmap.org/export/embed.html.evil")).toBe(false);
    expect(isAllowedMapEmbed("javascript:alert(1)")).toBe(false);
    expect(isAllowedMapEmbed("")).toBe(false);
  });

  it("refuses an unsupported map link when settings are saved, on the field", () => {
    const result = settingsUpdateSchema.safeParse({
      settings: { contact: { mapEmbedUrl: "https://example.com/map" } },
      expectedUpdatedAt: null,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(adminFieldErrors(result.error)).toHaveProperty(["contact.mapEmbedUrl"]);
    }
    expect(
      settingsUpdateSchema.safeParse({
        settings: { contact: { mapEmbedUrl: "https://www.google.com/maps/embed?pb=1" } },
        expectedUpdatedAt: null,
      }).success,
    ).toBe(true);
  });
});

describe("search-engine indexing (SRS 15.1)", () => {
  it("indexes only production deployments", () => {
    expect(isIndexingAllowed({})).toBe(false);
    expect(isIndexingAllowed({ VERCEL_ENV: "preview" })).toBe(false);
    expect(isIndexingAllowed({ VERCEL_ENV: "production" })).toBe(true);
    expect(isIndexingAllowed({ SITE_INDEXING: "on" })).toBe(true);
    expect(isIndexingAllowed({ SITE_INDEXING: "off", VERCEL_ENV: "production" })).toBe(false);
  });
});

describe("structured logs (SRS 13.2)", () => {
  it("records timestamp, severity, event and request ID", () => {
    const entry = formatLogEntry(
      "warn",
      "test-drive rate limited",
      { requestId: "req-12345678" },
      new Date("2026-12-07T10:00:00Z"),
    );
    expect(entry).toEqual({
      timestamp: "2026-12-07T10:00:00.000Z",
      level: "warn",
      event: "test_drive_rate_limited",
      requestId: "req-12345678",
    });
  });

  it("logs errors by name and message, with personal data and credentials removed", () => {
    const error = new Error(
      'E11000 duplicate key error dup key: { email: "sara@example.com" } from mongodb+srv://admin:s3cret@cluster.example.net, call +92 300 1234567',
    );
    const entry = formatLogEntry("error", "save failed", { error });
    const text = JSON.stringify(entry);
    expect(entry.error).toMatchObject({ name: "Error" });
    expect(text).not.toMatch(/sara@example|s3cret|admin:|300 1234567/);
    expect(text).toContain("dup key: {[redacted]}");
  });

  it("scrubs emails and phone numbers in free text", () => {
    expect(scrub("contact ali.khan+cars@mail.example.pk or 0300-1234567")).toBe(
      "contact [email] or [number]",
    );
  });
});
