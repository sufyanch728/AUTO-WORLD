import type { ChatContext, ChatTool } from "./tools";

/** One turn of the visible conversation, as the widget sends it. */
export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatRequest = {
  system: string;
  messages: ChatMessage[];
  tools: ChatTool[];
  ctx: ChatContext;
};

/** A provider runs the model and its tool calls until it has a reply for the visitor. */
export type ChatProvider = (request: ChatRequest) => Promise<string>;

/** Thrown when the provider is rate limited or out of quota, so the route can say "busy". */
export class ChatBusyError extends Error {
  constructor(cause?: unknown) {
    super("The chat provider is busy", { cause });
  }
}

/** Thrown when the provider rejects the API key, so the log names the setting to fix. */
export class ChatConfigError extends Error {
  constructor(setting: string, cause?: unknown) {
    super(`The chat provider rejected ${setting}. Check the key in your environment.`, { cause });
  }
}

/** Most model-and-tool rounds in one reply; stops a model that keeps calling tools. */
export const MAX_TOOL_ROUNDS = 5;

export const FALLBACK_REPLY =
  "Sorry, I couldn't finish that. Please try again, or call us and the team will help.";
