import "server-only";
import { SPAM_FIELDS, MIN_COMPLETION_MS } from "@/config/forms";

/**
 * Spam mitigation for public forms (FR-ENQ-008): a honeypot field people never see, a
 * minimum completion time, and an optional Cloudflare Turnstile check when its secret is set.
 */

export type SpamVerdict = "ok" | "honeypot" | "too_fast";

export function checkSpamSignals(body: Record<string, unknown>, nowMs: number): SpamVerdict {
  const honeypot = body[SPAM_FIELDS.honeypot];
  if (typeof honeypot === "string" && honeypot.trim() !== "") return "honeypot";

  const startedAt = Number(body[SPAM_FIELDS.startedAt]);
  // A missing or future timestamp is treated like an instant submission.
  if (!Number.isFinite(startedAt) || startedAt > nowMs || nowMs - startedAt < MIN_COMPLETION_MS) {
    return "too_fast";
  }
  return "ok";
}

export function isTurnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

/** Verifies a Turnstile token on the server; always passes when Turnstile is not configured. */
export async function verifyTurnstile(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (typeof token !== "string" || token === "" || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip !== "unknown") body.set("remoteip", ip);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch (error) {
    console.error("[spam] Turnstile verification failed:", (error as Error).message);
    return false;
  }
}
