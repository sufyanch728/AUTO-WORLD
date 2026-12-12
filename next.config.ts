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
    // Local files (uploads, seed images) are resized and served as AVIF or WebP by the
    // built-in optimizer; Cloudinary URLs use Cloudinary's own transformations through a
    // per-image loader (src/components/ui/app-image.tsx), so they are never optimized twice.
    formats: ["image/avif", "image/webp"],
    qualities: [75],
    localPatterns: [
      { pathname: "/uploads/**", search: "" },
      { pathname: "/images/**", search: "" },
    ],
    // Upload file names are unique and never reused, so an optimized copy never goes stale.
    minimumCacheTTL: 60 * 60 * 24 * 30,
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
      // Upload file names are unique and never reused, so browsers can keep the video.
      {
        source: "/uploads/videos/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
