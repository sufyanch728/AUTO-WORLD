import "server-only";
import { ApiError, GoogleGenAI, type Content, type Part } from "@google/genai";
import { runTool, toolInputSchema } from "../tools";
import {
  ChatBusyError,
  ChatConfigError,
  FALLBACK_REPLY,
  MAX_TOOL_ROUNDS,
  type ChatProvider,
} from "../types";

/**
 * Gemini provider (the default): function calling with the Google Gen AI SDK. Needs
 * GEMINI_API_KEY from Google AI Studio; GEMINI_MODEL picks the model.
 */

const DEFAULT_MODEL = "gemini-3.5-flash";

let client: GoogleGenAI | undefined;

export const geminiProvider: ChatProvider = async ({ system, messages, tools, ctx }) => {
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const functionDeclarations = tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: toolInputSchema(tool),
  }));
  const contents: Content[] = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: system,
          tools: [{ functionDeclarations }],
          maxOutputTokens: 2048,
        },
      });

      const calls = response.functionCalls ?? [];
      if (calls.length === 0) return response.text?.trim() || FALLBACK_REPLY;
      if (round === MAX_TOOL_ROUNDS) break;

      // The model's turn goes back unchanged, so any thought signatures are kept.
      const modelTurn = response.candidates?.[0]?.content;
      if (modelTurn) contents.push(modelTurn);
      const parts: Part[] = await Promise.all(
        calls.map(async (call) => ({
          functionResponse: {
            ...(call.id && { id: call.id }),
            name: call.name,
            response: { result: JSON.parse(await runTool(call.name ?? "", call.args, ctx, tools)) },
          },
        })),
      );
      contents.push({ role: "user", parts });
    }
  } catch (error) {
    const badKey = error instanceof ApiError && /api key/i.test(error.message);
    if (badKey || (error instanceof ApiError && (error.status === 401 || error.status === 403))) {
      throw new ChatConfigError("GEMINI_API_KEY", error);
    }
    if (error instanceof ApiError && (error.status === 429 || error.status >= 500)) {
      throw new ChatBusyError(error);
    }
    throw error;
  }
  return FALLBACK_REPLY;
};
