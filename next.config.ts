import type { NextConfig } from "next";
import { contentSecurityPolicy, isIndexingAllowed } from "./src/config/security";

// Security headers for every response (SRS 11.2); the policy itself is in src/config/security.ts.
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy({ dev: process.env.NODE_ENV === "development" }),
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    // Cloudinary resizes and converts images; local files are served as-is (SRS 9.2).
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      // Local and staging deployments are never indexed (SRS 15.1); the admin never is.
      ...(isIndexingAllowed(process.env) ? [] : [{ source: "/:path*", headers: noindex }]),
      { source: "/admin/:path*", headers: noindex },
    ];
  },
};

export default nextConfig;
