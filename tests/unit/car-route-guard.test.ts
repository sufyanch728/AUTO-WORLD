import { describe, expect, it } from "vitest";
import { decideCarRoute, parseSlugSegment, resolveCarRoute } from "@/lib/car-route-guard";

/** HTTP status decisions for vehicle detail URLs (FR-DETAIL-007, 008). */
describe("car route guard", () => {
  it("passes the current slug of a public listing", () => {
    expect(decideCarRoute("kia-1", { slug: "kia-1", status: "Available" }, false)).toEqual({
      kind: "pass",
    });
  });

  it("redirects a previous slug to the current one", () => {
    expect(decideCarRoute("kia-old", { slug: "kia-1", status: "Reserved" }, false)).toEqual({
      kind: "redirect",
      location: "/cars/kia-1",
    });
  });

  it("hides unknown, unpublished and (unless shown) sold listings", () => {
    expect(decideCarRoute("x", null, true).kind).toBe("not-found");
    expect(decideCarRoute("d", { slug: "d", status: "Draft" }, true).kind).toBe("not-found");
    expect(decideCarRoute("a", { slug: "a", status: "Archived" }, true).kind).toBe("not-found");
    expect(decideCarRoute("s", { slug: "s", status: "Sold" }, false).kind).toBe("not-found");
    expect(decideCarRoute("s", { slug: "s", status: "Sold" }, true).kind).toBe("pass");
  });

  it("rejects malformed path segments without a lookup", async () => {
    expect(parseSlugSegment("kia-sportage-2022")).toBe("kia-sportage-2022");
    for (const bad of ["", "BAD%20SLUG", "%E0%A4%A", "a--b", "x".repeat(101)]) {
      expect(parseSlugSegment(bad)).toBeNull();
    }
    expect(await resolveCarRoute("Bad%20Slug")).toEqual({ kind: "not-found" });
  });
});
