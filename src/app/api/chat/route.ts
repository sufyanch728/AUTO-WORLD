import { z } from "zod";
import { RATE_LIMITS } from "@/config/constants";
import { apiError, apiOk, getRequestId } from "@/lib/api";
import { isChatEnabled, replyToChat } from "@/lib/chat/agent";
import { ChatBusyError, ChatConfigError } from "@/lib/chat/types";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/db";
import { log } from "@/lib/logger";
import { rateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIp, isSameOrigin, readJsonBody } from "@/lib/request";
import { getSiteSettings } from "@/lib/site-settings";

/**
 * POST /api/chat: one reply from the website's chat assistant. The widget sends the
 * visible conversation (nothing is stored server-side apart from any lead the visitor
 * asks to send). Limited per visitor so the free model quota cannot be drained.
 */

const CHAT_LIMITS: Record<string, RateLimitRule> = {
  burst: RATE_LIMITS.chatBurst,
  daily: RATE_LIMITS.chatDaily,
};

const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 1000;

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
      }),
    )
    .min(1)
    .refine((m) => m.at(-1)?.role === "user", "The last message must be the visitor's")
    // Only the latest turns are sent to the model; older ones are dropped, not refused.
    .transform((m) => m.slice(-MAX_MESSAGES))
    .transform((m) => (m[0]?.role === "assistant" ? m.slice(1) : m)),
});

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  const noStore = { "Cache-Control": "no-store" };

  if (!isChatEnabled()) return apiError(requestId, "NOT_FOUND", "Chat is not available.");
  if (!isSameOrigin(request))
    return apiError(requestId, "FORBIDDEN", "This request is not allowed.");
  if (!isDatabaseConfigured()) {
    return apiError(requestId, "INTERNAL_ERROR", "Chat is unavailable right now.");
  }

  const body = await readJsonBody(request, 64 * 1024);
  const parsed = body.ok ? bodySchema.safeParse(body.data) : null;
  if (!parsed?.success) {
    return apiError(requestId, "VALIDATION_ERROR", "Messages are limited to 1,000 characters.");
  }

  // The salt keeps raw IPs out of the counters' keys even if hashes leak.
  const ip = clientIp(request);
  const visitor = `${process.env.CHAT_IP_SALT ?? ""}:${ip}`;
  for (const [scope, rule] of Object.entries(CHAT_LIMITS)) {
    const limit = await rateLimit(`chat:${scope}`, visitor, rule);
    if (!limit.ok) {
      log.warn("chat.rate_limited", { requestId, scope });
      return apiError(
        requestId,
        "RATE_LIMITED",
        "You've sent a lot of messages. Please wait a little, or call us for help.",
        { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
  }

  try {
    await connectToDatabase();
    const settings = await getSiteSettings();
    const reply = await replyToChat(parsed.data.messages, {
      settings,
      now: new Date(),
      ip,
      requestId,
    });
    return apiOk(requestId, { reply }, { headers: noStore });
  } catch (error) {
    if (error instanceof ChatBusyError) {
      log.warn("chat.provider_busy", { requestId, error: error.cause });
      return apiError(
        requestId,
        "RATE_LIMITED",
        "Our assistant is very busy right now. Please try again in a minute, or call us.",
        { headers: { "Retry-After": "60" } },
      );
    }
    if (error instanceof ChatConfigError) {
      log.error("chat.provider_key_rejected", { requestId, problem: error.message });
    } else {
      log.error("chat.failed", { requestId, error });
    }
    return apiError(requestId, "INTERNAL_ERROR", "Sorry, something went wrong. Please try again.");
  }
}
