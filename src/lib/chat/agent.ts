import "server-only";
import { buildSystemPrompt } from "./prompt";
import { claudeProvider } from "./providers/claude";
import { geminiProvider } from "./providers/gemini";
import { log } from "@/lib/logger";
import { CHAT_TOOLS, stockSnapshot, type ChatContext } from "./tools";
import type { ChatMessage, ChatProvider } from "./types";

/**
 * The chat assistant. CHAT_PROVIDER picks the model service: "gemini" (default, free
 * tier) or "claude". The assistant is switched on only when that provider's key is set.
 */

type Env = Record<string, string | undefined>;

export type ChatProviderName = "gemini" | "claude";

export function chatProviderName(env: Env = process.env): ChatProviderName {
  return env.CHAT_PROVIDER?.trim().toLowerCase() === "claude" ? "claude" : "gemini";
}

export function isChatEnabled(env: Env = process.env): boolean {
  const key = chatProviderName(env) === "claude" ? env.ANTHROPIC_API_KEY : env.GEMINI_API_KEY;
  return Boolean(key?.trim());
}

const PROVIDERS: Record<ChatProviderName, ChatProvider> = {
  gemini: geminiProvider,
  claude: claudeProvider,
};

export async function replyToChat(messages: ChatMessage[], ctx: ChatContext): Promise<string> {
  const provider = PROVIDERS[chatProviderName()];
  // The live stock summary goes in the instructions, so the assistant knows what we
  // carry (colours, brands, prices) even when the model skips a tool call.
  const stock = await stockSnapshot(ctx.settings).catch((error: unknown) => {
    log.warn("chat.stock_summary_failed", { requestId: ctx.requestId, error });
    return undefined;
  });
  return provider({
    system: buildSystemPrompt(ctx.settings, ctx.now, stock && JSON.stringify(stock)),
    messages,
    tools: CHAT_TOOLS,
    ctx,
  });
}
