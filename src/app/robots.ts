import type { MetadataRoute } from "next";
import { isIndexingAllowed } from "@/config/security";
import { absoluteUrl } from "@/lib/seo";

/**
 * Keeps crawlers out of the admin area and the API (FR-SEO-003), and out of the whole
 * site on local and staging deployments (SRS 15.1).
 */
export default function robots(): MetadataRoute.Robots {
  if (!isIndexingAllowed(process.env)) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
