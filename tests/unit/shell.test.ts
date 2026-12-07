import { describe, expect, it } from "vitest";
import { PUBLIC_NAV, isActivePath } from "@/config/navigation";
import { countStoredIds } from "@/lib/browser-lists";
import { mailtoHref, safeExternalUrl, telHref, whatsappHref } from "@/lib/contact";

describe("public navigation (FR-UI-001)", () => {
  it("links to Home, Cars, Compare, Favourites, About and Contact in that order", () => {
    expect(PUBLIC_NAV.map((i) => i.label)).toEqual([
      "Home",
      "Cars",
      "Compare",
      "Favourites",
      "About",
      "Contact",
    ]);
  });

  it("shows counts on Compare and Favourites only", () => {
    expect(PUBLIC_NAV.filter((i) => i.countOf).map((i) => i.countOf)).toEqual([
      "compare",
      "favourites",
    ]);
  });

  it("matches Home exactly and other items on nested pages", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/cars", "/")).toBe(false);
    expect(isActivePath("/cars/toyota-corolla-2022", "/cars")).toBe(true);
    expect(isActivePath("/carsales", "/cars")).toBe(false);
    expect(isActivePath(null, "/cars")).toBe(false);
  });
});

describe("browser list counts", () => {
  it("counts unique non-empty string ids", () => {
    expect(countStoredIds('["a","b","a",""]')).toBe(2);
  });

  it("treats missing or malformed storage as empty", () => {
    expect(countStoredIds(null)).toBe(0);
    expect(countStoredIds("not json")).toBe(0);
    expect(countStoredIds('{"a":1}')).toBe(0);
    expect(countStoredIds("[1,2,null]")).toBe(0);
  });
});

describe("contact links (SRS 5.8)", () => {
  it("builds tel: links keeping only a leading plus and digits", () => {
    expect(telHref("+92 300 123-4567")).toBe("tel:+923001234567");
    expect(telHref("042 3576 0000")).toBe("tel:04235760000");
    expect(telHref("")).toBeNull();
  });

  it("validates email addresses for mailto:", () => {
    expect(mailtoHref(" sales@example.com ")).toBe("mailto:sales@example.com");
    expect(mailtoHref("not-an-email")).toBeNull();
  });

  it("builds wa.me links from international numbers", () => {
    expect(whatsappHref("+92 300 1234567")).toBe("https://wa.me/923001234567");
    expect(whatsappHref("+923001234567", "Hi there")).toBe(
      "https://wa.me/923001234567?text=Hi%20there",
    );
    expect(whatsappHref("123")).toBeNull();
  });

  it("only allows absolute http(s) URLs as external links", () => {
    expect(safeExternalUrl("https://instagram.com/dealer")).toBe("https://instagram.com/dealer");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("/relative")).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});
