import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { runTool, toolInputSchema } from "../tools";
import {
  ChatBusyError,
  ChatConfigError,
  FALLBACK_REPLY,
  MAX_TOOL_ROUNDS,
  type ChatProvider,
} from "../types";

/**
 * Claude provider (CHAT_PROVIDER=claude): a manual Messages API tool loop. The client
 * reads ANTHROPIC_API_KEY from the environment; CHAT_MODEL picks the model.
 */

const DEFAULT_MODEL = "claude-haiku-5-5";

let client: Anthropic | undefined;

export const claudeProvider: ChatProvider = async ({ system, messages, tools, ctx }) => {
  client ??= new Anthropic({ maxRetries: 1, timeout: 30_000 });
  const model = process.env.CHAT_MODEL?.trim() || DEFAULT_MODEL;
  const toolDefs: Anthropic.Tool[] = tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: toolInputSchema(tool) as Anthropic.Tool.InputSchema,
  }));
  const history: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.messages.create({
        model,
        max_tokens: 2048,
        // The rules and tool list are the same for every visitor, so cache them.
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools: toolDefs,
        messages: history,
        output_config: { effort: "low" }, // short chat replies; keeps latency and cost down
      });

      if (response.stop_reason === "refusal") return FALLBACK_REPLY;

      const toolCalls = response.content.filter(
        (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
      );
      if (response.stop_reason !== "tool_use" || toolCalls.length === 0) {
        const text = response.content
          .filter((block): block is Anthropic.TextBlock => block.type === "text")
          .map((block) => block.text)
          .join("")
          .trim();
        return text || FALLBACK_REPLY;
      }
      if (round === MAX_TOOL_ROUNDS) break;

      history.push({ role: "assistant", content: response.content });
      // Every result for this turn goes back in one user message.
      const results: Anthropic.ToolResultBlockParam[] = await Promise.all(
        toolCalls.map(async (call) => ({
          type: "tool_result" as const,
          tool_use_id: call.id,
          content: await runTool(call.name, call.input, ctx, tools),
        })),
      );
      history.push({ role: "user", content: results });
    }
  } catch (error) {
    if (
      error instanceof Anthropic.AuthenticationError ||
      error instanceof Anthropic.PermissionDeniedError
    ) {
      throw new ChatConfigError("ANTHROPIC_API_KEY", error);
    }
    if (
      error instanceof Anthropic.RateLimitError ||
      error instanceof Anthropic.InternalServerError
    ) {
      throw new ChatBusyError(error);
    }
    throw error;
  }
  return FALLBACK_REPLY;
};
