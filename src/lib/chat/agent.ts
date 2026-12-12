import "server-only";
import { buildSystemPrompt } from "./prompt";
import { claudeProvider } from "./providers/claude";
import { geminiProvider } from "./providers/gemini";
import { CHAT_TOOLS, type ChatContext } from "./tools";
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
  return provider({
    system: buildSystemPrompt(ctx.settings, ctx.now),
    messages,
    tools: CHAT_TOOLS,
    ctx,
  });
}
