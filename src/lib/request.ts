import "server-only";

/** Request helpers for public endpoints (SRS 7.4, 11). */

/** The client address: first X-Forwarded-For hop (set by the host's proxy), else X-Real-IP. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Same-origin check for state-changing requests (403 on failure, SRS 7.4). Browsers send
 * Origin on cross-site POSTs; without it, Sec-Fetch-Site tells a cross-site request apart.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export type JsonBody = { ok: true; data: unknown } | { ok: false; reason: "too_large" | "invalid" };

/** Reads a JSON body of at most `maxBytes`, without trusting Content-Length. */
export async function readJsonBody(request: Request, maxBytes = 16_384): Promise<JsonBody> {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return { ok: false, reason: "invalid" };
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return { ok: false, reason: "too_large" };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, reason: "too_large" };
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
