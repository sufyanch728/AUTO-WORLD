import "server-only";
import { createHash } from "node:crypto";
import { RateLimitCounter } from "@/models";
import { connectToDatabase, isDatabaseConfigured } from "./db";

/**
 * Rate limiting (BR-015, FR-ENQ-008, NFR-SCALE-001). Fixed windows in a store shared by
 * every server instance: Upstash Redis when RATE_LIMIT_STORE_URL and _TOKEN are set,
 * otherwise MongoDB. Client identifiers are hashed before they are stored.
 *
 * If the store cannot be reached the request is allowed and the failure is logged, so
 * an outage never loses a customer's enquiry. Spam checks and duplicate detection still apply.
 */

export type RateLimitRule = { limit: number; windowSeconds: number };
export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSeconds: number };

/** Returns the window's count, after adding one when `increment` is true. */
type Store = (key: string, windowSeconds: number, increment?: boolean) => Promise<number>;

function hashId(id: string): string {
  return createHash("sha256").update(id).digest("base64url").slice(0, 32);
}

/** Counter key for the current window, plus the seconds until it ends. */
export function windowKey(
  scope: string,
  id: string,
  windowSeconds: number,
  nowMs: number,
): { key: string; resetInSeconds: number } {
  const windowMs = windowSeconds * 1000;
  const start = Math.floor(nowMs / windowMs) * windowMs;
  return {
    key: `${scope}:${hashId(id)}:${start}`,
    resetInSeconds: Math.max(1, Math.ceil((start + windowMs - nowMs) / 1000)),
  };
}

const upstashStore =
  (url: string, token: string): Store =>
  async (key, windowSeconds, increment = true) => {
    const commands = increment
      ? [
          ["INCR", `rl:${key}`],
          ["EXPIRE", `rl:${key}`, String(windowSeconds), "NX"],
        ]
      : [["GET", `rl:${key}`]];
    const response = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`rate-limit store responded ${response.status}`);
    const [first] = (await response.json()) as Array<{ result?: number | string | null }>;
    if (!increment) return Number(first?.result ?? 0) || 0;
    if (typeof first?.result !== "number") throw new Error("rate-limit store returned no count");
    return first.result;
  };

const mongoStore: Store = async (key, windowSeconds, increment = true) => {
  await connectToDatabase();
  if (!increment) return (await RateLimitCounter.findById(key, { count: 1 }).lean())?.count ?? 0;
  const update = {
    $inc: { count: 1 },
    // Kept a little past the window so the TTL monitor's delay never resets a live window.
    $setOnInsert: { expiresAt: new Date(Date.now() + (windowSeconds + 60) * 1000) },
  };
  for (let attempt = 0; ; attempt++) {
    try {
      const doc = await RateLimitCounter.findOneAndUpdate({ _id: key }, update, {
        upsert: true,
        returnDocument: "after",
        lean: true,
      });
      return doc?.count ?? 1;
    } catch (error) {
      // Two first requests in the same window can race on the upsert; the retry increments.
      if ((error as { code?: number }).code === 11000 && attempt === 0) continue;
      throw error;
    }
  }
};

/** Development without a database: per-process memory (not shared, never used in production). */
const memory = new Map<string, { count: number; expiresAt: number }>();
const memoryStore: Store = async (key, windowSeconds, increment = true) => {
  const now = Date.now();
  for (const [k, v] of memory) if (v.expiresAt <= now) memory.delete(k);
  if (!increment) return memory.get(key)?.count ?? 0;
  const entry = memory.get(key) ?? { count: 0, expiresAt: now + windowSeconds * 1000 };
  entry.count += 1;
  memory.set(key, entry);
  return entry.count;
};

function currentStore(): Store {
  const url = process.env.RATE_LIMIT_STORE_URL?.trim();
  const token = process.env.RATE_LIMIT_STORE_TOKEN?.trim();
  if (url && token) return upstashStore(url, token);
  if (isDatabaseConfigured()) return mongoStore;
  return memoryStore;
}

export async function rateLimit(
  scope: string,
  clientId: string,
  rule: RateLimitRule,
  store: Store = currentStore(),
): Promise<RateLimitResult> {
  const { key, resetInSeconds } = windowKey(scope, clientId, rule.windowSeconds, Date.now());
  try {
    const count = await store(key, rule.windowSeconds);
    const ok = count <= rule.limit;
    return {
      ok,
      remaining: Math.max(0, rule.limit - count),
      retryAfterSeconds: ok ? 0 : resetInSeconds,
    };
  } catch (error) {
    console.error(`[rate-limit] ${scope}: store unavailable:`, (error as Error).message);
    return { ok: true, remaining: rule.limit, retryAfterSeconds: 0 };
  }
}

/**
 * Whether a client is already over a limit, without counting this request. Used where
 * only failures count (sign-in, FR-AUTH-009): check first, record with rateLimit() on failure.
 */
export async function isRateLimited(
  scope: string,
  clientId: string,
  rule: RateLimitRule,
  store: Store = currentStore(),
): Promise<boolean> {
  const { key } = windowKey(scope, clientId, rule.windowSeconds, Date.now());
  try {
    return (await store(key, rule.windowSeconds, false)) >= rule.limit;
  } catch (error) {
    console.error(`[rate-limit] ${scope}: store unavailable:`, (error as Error).message);
    return false;
  }
}
