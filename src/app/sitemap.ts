import type { MetadataRoute } from "next";
import { carHref } from "@/config/inventory";
import { absoluteUrl } from "@/lib/seo";
import { getPublicCarSlugs } from "@/services/car-detail";

/** Public pages plus Available and Reserved vehicles only (FR-SEO-003, BR-002). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cars = await getPublicCarSlugs(["Available", "Reserved"]);
  const pages: MetadataRoute.Sitemap = ["/", "/cars", "/about", "/contact", "/privacy"].map(
    (path) => ({ url: absoluteUrl(path) }),
  );
  return [
    ...pages,
    ...cars.map((c) => ({
      url: absoluteUrl(carHref(c.slug)),
      ...(c.updatedAt && { lastModified: c.updatedAt }),
    })),
  ];
}
