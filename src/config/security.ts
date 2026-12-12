/**
 * Browser security policy (SRS 11.2) and search-engine indexing (SRS 15.1).
 * Plain module with no server-only imports: next.config.ts, validation and pages share it.
 */

/**
 * Map embeds the contact page may frame. A source ending in "/" allows every path under
 * it; otherwise the path must match exactly (the same rule CSP applies to frame-src).
 */
export const MAP_EMBED_SOURCES = [
  "https://www.google.com/maps/",
  "https://maps.google.com/",
  "https://www.openstreetmap.org/export/embed.html",
  "https://www.bing.com/maps/embed",
] as const;

export function isAllowedMapEmbed(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
  const target = `${parsed.origin}${parsed.pathname}`;
  return MAP_EMBED_SOURCES.some((source) =>
    source.endsWith("/") ? target.startsWith(source) : target === source,
  );
}

const CLOUDINARY_IMAGES = "https://res.cloudinary.com";
const CLOUDINARY_UPLOADS = "https://api.cloudinary.com";
const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * Content-Security-Policy for every page. Public pages are prerendered (partial
 * prerendering), so per-request nonces are not available and inline framework scripts
 * are allowed by 'unsafe-inline'; everything else is limited to known origins.
 */
export function contentSecurityPolicy({ dev }: { dev: boolean }): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'unsafe-eval' only in development, where React uses eval for debugging.
    "script-src": ["'self'", "'unsafe-inline'", TURNSTILE, ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", CLOUDINARY_IMAGES],
    "font-src": ["'self'"],
    // Hero background video: an upload (this site or Cloudinary) or an https link.
    "media-src": ["'self'", "https:"],
    "connect-src": ["'self'", CLOUDINARY_UPLOADS, TURNSTILE],
    "frame-src": [TURNSTILE, ...MAP_EMBED_SOURCES],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!dev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

/**
 * Whether search engines may index this deployment. Only production is indexed: on Vercel
 * that is VERCEL_ENV=production; elsewhere set SITE_INDEXING=on for production and leave
 * it off (the default) for local and staging. SITE_INDEXING always wins when set.
 */
export function isIndexingAllowed(env: Record<string, string | undefined>): boolean {
  const flag = env.SITE_INDEXING?.trim().toLowerCase();
  if (flag === "on" || flag === "true") return true;
  if (flag === "off" || flag === "false") return false;
  return env.VERCEL_ENV === "production";
}
