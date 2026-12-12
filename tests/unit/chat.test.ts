import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSiteSettings } from "@/validations/site-settings";

/** The chat assistant: tools over the site's services, prompt, providers and route. */

const h = vi.hoisted(() => ({
  searchInventory: vi.fn(),
  searchStockByColour: vi.fn(),
  getStockOverview: vi.fn(),
  getCarBySlug: vi.fn(),
  isCarAvailableForTestDrive: vi.fn(async () => true),
  createEnquiry: vi.fn(),
  createTestDriveRequest: vi.fn(),
  notifyEnquiry: vi.fn(async () => {}),
  notifyTestDrive: vi.fn(async () => {}),
  rateLimit: vi.fn(async () => ({ ok: true, remaining: 1, retryAfterSeconds: 0 })),
  after: [] as Array<() => unknown>,
  anthropicCreate: vi.fn(),
  geminiGenerate: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => unknown) => h.after.push(task),
}));
vi.mock("@/services/inventory", () => ({ searchInventory: h.searchInventory }));
vi.mock("@/services/chat-stock", () => ({
  searchStockByColour: h.searchStockByColour,
  getStockOverview: h.getStockOverview,
}));
vi.mock("@/services/car-detail", () => ({ getCarBySlug: h.getCarBySlug }));
vi.mock("@/services/leads", () => ({
  createEnquiry: h.createEnquiry,
  createTestDriveRequest: h.createTestDriveRequest,
  isCarAvailableForTestDrive: h.isCarAvailableForTestDrive,
}));
vi.mock("@/lib/lead-notifications", () => ({
  notifyEnquiry: h.notifyEnquiry,
  notifyTestDrive: h.notifyTestDrive,
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: h.rateLimit }));
vi.mock("@/lib/db", () => ({
  connectToDatabase: async () => {},
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/site-settings", () => ({ getSiteSettings: async () => resolveSiteSettings({}) }));

vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  class RateLimitError extends APIError {}
  class InternalServerError extends APIError {}
  class AuthenticationError extends APIError {}
  class PermissionDeniedError extends APIError {}
  class Anthropic {
    static RateLimitError = RateLimitError;
    static InternalServerError = InternalServerError;
    static AuthenticationError = AuthenticationError;
    static PermissionDeniedError = PermissionDeniedError;
    messages = { create: h.anthropicCreate };
  }
  return { default: Anthropic };
});
vi.mock("@google/genai", () => {
  class ApiError extends Error {
    constructor(public status: number) {
      super(`status ${status}`);
    }
  }
  class GoogleGenAI {
    models = { generateContent: h.geminiGenerate };
  }
  return { ApiError, GoogleGenAI };
});

const { CHAT_TOOLS, runTool, splitColour, toolInputSchema } = await import("@/lib/chat/tools");
const { buildSystemPrompt } = await import("@/lib/chat/prompt");
const { chatProviderName, isChatEnabled } = await import("@/lib/chat/agent");
const { claudeProvider } = await import("@/lib/chat/providers/claude");
const { geminiProvider } = await import("@/lib/chat/providers/gemini");
const { ChatBusyError, ChatConfigError, FALLBACK_REPLY } = await import("@/lib/chat/types");
const Anthropic = (await import("@anthropic-ai/sdk")).default;
const { ApiError } = await import("@google/genai");

const settings = resolveSiteSettings({}); // PKR, Asia/Karachi, Mon–Sat 10–18, 24 h notice
const now = new Date("2026-12-07T04:00:00Z"); // Monday 09:00 in Karachi
const ctx = { settings, now, ip: "203.0.113.9", requestId: "req-1" };
const CAR_ID = "65a000000000000000000001";
const car = {
  id: CAR_ID,
  slug: "toyota-corolla-2021",
  title: "Toyota Corolla 2021",
  price: 5_200_000,
  year: 2021,
  mileage: 42_000,
  status: "Available",
  image: null,
  features: ["Sunroof"],
  images: [],
  seo: {},
};
const call = async (name: string, input: unknown) => JSON.parse(await runTool(name, input, ctx));

beforeEach(() => {
  vi.clearAllMocks();
  h.after.length = 0;
  h.getCarBySlug.mockResolvedValue({ kind: "found", car });
  h.searchInventory.mockResolvedValue({
    cars: [car],
    total: 1,
    page: 1,
    pageSize: 6,
    totalPages: 1,
  });
  h.createTestDriveRequest.mockResolvedValue({
    kind: "created",
    id: "65a0000000000000000abcde",
    duplicate: false,
    carSnapshot: { title: car.title, slug: car.slug, price: car.price },
  });
  h.createEnquiry.mockResolvedValue({
    kind: "created",
    id: "65a0000000000000000fffff",
    duplicate: false,
  });
});

describe("chat tools", () => {
  it("search_inventory maps filters onto the inventory query and returns compact results", async () => {
    const result = await call("search_inventory", {
      keywords: "Corolla",
      max_price: 6_000_000,
      transmission: "Automatic",
      body_type: "Sedan",
    });
    const [query, showSold] = h.searchInventory.mock.calls[0]!;
    expect(query).toMatchObject({
      q: "Corolla",
      maxPrice: 6_000_000,
      transmissions: ["Automatic"],
      bodyTypes: ["Sedan"],
      sort: "newest",
      pageSize: 6,
    });
    expect(showSold).toBe(settings.inventory.showSoldListings);
    expect(result.total).toBe(1);
    expect(result.cars[0]).toMatchObject({
      slug: car.slug,
      url: "/cars/toyota-corolla-2021",
      year: 2021,
    });
    expect(result.cars[0].price).toMatch(/5,200,000/);
    expect(result.see_all_url).toBe(
      "/cars?q=Corolla&body=Sedan&transmission=Automatic&maxPrice=6000000",
    );
  });

  it("search_inventory filters by colour through the colour search", async () => {
    h.searchStockByColour.mockResolvedValue({
      cars: [{ ...car, colour: "Crystal Black" }],
      total: 1,
    });
    const result = await call("search_inventory", { colour: "black", max_price: 6_000_000 });
    const [query, colour] = h.searchStockByColour.mock.calls[0]!;
    expect(query).toMatchObject({ maxPrice: 6_000_000 });
    expect(colour).toBe("black");
    expect(h.searchInventory).not.toHaveBeenCalled();
    expect(result.cars[0]).toMatchObject({ slug: car.slug, colour: "Crystal Black" });
  });

  it("turns colour words in keywords into a colour filter", async () => {
    expect(splitColour("kala Corolla")).toEqual({ keywords: "Corolla", colour: "black" });
    expect(splitColour("red colour")).toEqual({ keywords: undefined, colour: "red" });
    expect(splitColour("Civic")).toEqual({ keywords: "Civic", colour: undefined });
    h.searchStockByColour.mockResolvedValue({ cars: [car], total: 1 });
    await call("search_inventory", { keywords: "laal" });
    expect(h.searchStockByColour.mock.calls[0]![1]).toBe("red");
  });

  it("adds what we do have when a search finds nothing", async () => {
    h.searchInventory.mockResolvedValue({
      cars: [],
      total: 0,
      page: 1,
      pageSize: 6,
      totalPages: 0,
    });
    h.getStockOverview.mockResolvedValue({
      total: 1,
      byStatus: [],
      brands: [],
      bodyTypes: [],
      fuelTypes: [],
      transmissions: [],
      colours: [{ value: "Fire Red", count: 1 }],
      priceMin: 4_350_000,
      priceMax: 4_350_000,
      cheapest: [{ title: car.title, slug: car.slug, price: 4_350_000 }],
    });
    const result = await call("search_inventory", { max_price: 300_000 });
    expect(result.total).toBe(0);
    expect(result.what_we_have.cheapest_available[0].url).toBe("/cars/toyota-corolla-2021");
  });

  it("get_stock_overview summarises colours, brands and the cheapest cars", async () => {
    h.getStockOverview.mockResolvedValue({
      total: 2,
      byStatus: [{ value: "Available", count: 2 }],
      priceMin: 4_350_000,
      priceMax: 9_899_000,
      yearMin: 2020,
      yearMax: 2024,
      brands: [{ value: "Toyota", count: 2 }],
      bodyTypes: [],
      fuelTypes: [],
      transmissions: [],
      colours: [{ value: "Fire Red", count: 1 }],
      cheapest: [{ title: car.title, slug: car.slug, price: 4_350_000, year: 2024 }],
    });
    const result = await call("get_stock_overview", {});
    expect(result.total_cars).toBe(2);
    expect(result.colours).toEqual([{ value: "Fire Red", count: 1 }]);
    expect(result.price_range.from).toMatch(/4,350,000/);
    expect(result.cheapest_available[0].url).toBe("/cars/toyota-corolla-2021");
  });

  it("returns problems to the model as { error } instead of throwing", async () => {
    expect(await call("nope", {})).toEqual({ error: "Unknown tool: nope" });
    expect((await call("search_inventory", { fuel_type: "Steam" })).error).toMatch(/Invalid input/);
    h.searchInventory.mockRejectedValueOnce(new Error("db down"));
    expect((await call("search_inventory", {})).error).toMatch(/lookup failed/);
  });

  it("get_test_drive_slots offers only policy slots for an Available car", async () => {
    const dates = await call("get_test_drive_slots", { car_slug: car.slug });
    expect(dates.dates[0]).toBe("2026-12-08"); // 24 h notice rules out Monday
    const day = await call("get_test_drive_slots", { car_slug: car.slug, date: "2026-12-09" });
    expect(day.slots[0]).toMatchObject({ start: "2026-12-09T05:00:00.000Z" });
    h.isCarAvailableForTestDrive.mockResolvedValueOnce(false);
    expect((await call("get_test_drive_slots", { car_slug: car.slug })).error).toBeTruthy();
  });

  it("save_lead books a test-drive request marked as coming from the chatbot", async () => {
    const result = await call("save_lead", {
      kind: "test_drive",
      name: "Ali Khan",
      phone: "0300 1234567",
      car_slug: car.slug,
      requested_at: "2026-12-09T06:00:00.000Z",
    });
    expect(result).toEqual({ ok: true, reference: "0ABCDE", status: "Pending" });
    const [input, , , source] = h.createTestDriveRequest.mock.calls[0]!;
    expect(input).toMatchObject({ carId: CAR_ID, phone: "+923001234567", consent: true });
    expect(source).toBe("chatbot");
    expect(h.rateLimit).toHaveBeenCalledWith("form:chatbot", ctx.ip, expect.anything());
    await Promise.all(h.after.map((task) => task()));
    expect(h.notifyTestDrive).toHaveBeenCalledOnce();
  });

  it("save_lead sends callbacks to the enquiries queue with the chatbot source", async () => {
    const result = await call("save_lead", {
      kind: "callback",
      name: "Sara",
      phone: "03211234567",
      message: "Wants to discuss financing",
    });
    expect(result).toMatchObject({ ok: true, status: "New" });
    expect(h.createEnquiry.mock.calls[0]![0]).toMatchObject({
      type: "general",
      source: "chatbot",
      phone: "+923211234567",
      message: "Callback requested via the chat assistant.\n\nWants to discuss financing",
    });
  });

  it("save_lead refuses an invalid phone or a rate-limited visitor without saving", async () => {
    const bad = await call("save_lead", { kind: "enquiry", name: "Sara", phone: "12" });
    expect(bad.ok).toBe(false);
    h.rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, retryAfterSeconds: 60 });
    const limited = await call("save_lead", {
      kind: "enquiry",
      name: "Sara",
      phone: "03211234567",
    });
    expect(limited.ok).toBe(false);
    expect(h.createEnquiry).not.toHaveBeenCalled();
  });

  it("describes every tool with a plain object JSON Schema", () => {
    for (const tool of CHAT_TOOLS) {
      const schema = toolInputSchema(tool);
      expect(schema.type).toBe("object");
      expect(schema).not.toHaveProperty("$schema");
    }
  });
});

describe("chat setup", () => {
  it("defaults to Gemini and switches on only when the provider's key is set", () => {
    expect(chatProviderName({})).toBe("gemini");
    expect(chatProviderName({ CHAT_PROVIDER: "Claude" })).toBe("claude");
    expect(isChatEnabled({})).toBe(false);
    expect(isChatEnabled({ GEMINI_API_KEY: "k" })).toBe(true);
    expect(isChatEnabled({ CHAT_PROVIDER: "claude", GEMINI_API_KEY: "k" })).toBe(false);
    expect(isChatEnabled({ CHAT_PROVIDER: "claude", ANTHROPIC_API_KEY: "k" })).toBe(true);
  });

  it("builds the prompt from the site settings", () => {
    const prompt = buildSystemPrompt(
      resolveSiteSettings({
        identity: { dealershipName: "AW Motors" },
        contact: { phone: "+92 300 0000000" },
      }),
      now,
    );
    expect(prompt).toContain("AW Motors");
    expect(prompt).toContain("Phone: +92 300 0000000");
    expect(prompt).toContain("1 lakh = 100,000");
    expect(prompt).toContain("Currency: PKR");
  });
});

const request = {
  system: "rules",
  messages: [{ role: "user" as const, content: "Any Corollas?" }],
  tools: CHAT_TOOLS,
  ctx,
};

describe("Claude provider", () => {
  it("runs tool calls and sends every result back in one user message", async () => {
    h.anthropicCreate
      .mockResolvedValueOnce({
        stop_reason: "tool_use",
        content: [
          { type: "tool_use", id: "t1", name: "search_inventory", input: { keywords: "Corolla" } },
          { type: "tool_use", id: "t2", name: "get_car_details", input: { slug: car.slug } },
        ],
      })
      .mockResolvedValueOnce({
        stop_reason: "end_turn",
        content: [{ type: "text", text: "We have one." }],
      });
    expect(await claudeProvider(request)).toBe("We have one.");
    const second = h.anthropicCreate.mock.calls[1]![0];
    expect(second.output_config).toEqual({ effort: "low" });
    const last = second.messages.at(-1);
    expect(last.role).toBe("user");
    expect(last.content.map((b: { tool_use_id: string }) => b.tool_use_id)).toEqual(["t1", "t2"]);
  });

  it("falls back on a refusal and reports rate limits as busy", async () => {
    h.anthropicCreate.mockResolvedValueOnce({ stop_reason: "refusal", content: [] });
    expect(await claudeProvider(request)).toBe(FALLBACK_REPLY);
    h.anthropicCreate.mockRejectedValueOnce(
      new (Anthropic.RateLimitError as unknown as new () => Error)(),
    );
    await expect(claudeProvider(request)).rejects.toBeInstanceOf(ChatBusyError);
  });
});

describe("Gemini provider", () => {
  it("answers function calls and returns the final text", async () => {
    h.geminiGenerate
      .mockResolvedValueOnce({
        functionCalls: [{ id: "c1", name: "search_inventory", args: { keywords: "Corolla" } }],
        candidates: [
          { content: { role: "model", parts: [{ functionCall: { name: "search_inventory" } }] } },
        ],
      })
      .mockResolvedValueOnce({ functionCalls: undefined, text: "Yes, one Corolla." });
    expect(await geminiProvider(request)).toBe("Yes, one Corolla.");
    const contents = h.geminiGenerate.mock.calls[1]![0].contents;
    expect(contents.at(-2).role).toBe("model");
    expect(contents.at(-1).parts[0].functionResponse).toMatchObject({
      id: "c1",
      name: "search_inventory",
    });
  });

  it("reports a rejected key as a configuration problem", async () => {
    const error = new (ApiError as unknown as new (status: number) => Error)(400);
    error.message = "API key not valid. Please pass a valid API key.";
    h.geminiGenerate.mockRejectedValueOnce(error);
    await expect(geminiProvider(request)).rejects.toBeInstanceOf(ChatConfigError);
  });

  it("reports quota errors as busy", async () => {
    h.geminiGenerate.mockRejectedValueOnce(
      new (ApiError as unknown as new (status: number) => Error)(429),
    );
    await expect(geminiProvider(request)).rejects.toBeInstanceOf(ChatBusyError);
  });
});

describe("POST /api/chat", () => {
  const post = (body: unknown) =>
    new Request("http://localhost:3000/api/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        host: "localhost:3000",
      },
      body: JSON.stringify(body),
    });

  it("is off without a key, validates the conversation and rate limits visitors", async () => {
    const { POST } = await import("@/app/api/chat/route");
    delete process.env.GEMINI_API_KEY;
    expect((await POST(post({ messages: [{ role: "user", content: "hi" }] }))).status).toBe(404);

    process.env.GEMINI_API_KEY = "test-key";
    try {
      expect((await POST(post({ messages: [{ role: "assistant", content: "hi" }] }))).status).toBe(
        400,
      );
      expect(
        (await POST(post({ messages: [{ role: "user", content: "x".repeat(1001) }] }))).status,
      ).toBe(400);

      h.rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, retryAfterSeconds: 30 });
      const limited = await POST(post({ messages: [{ role: "user", content: "hi" }] }));
      expect(limited.status).toBe(429);
      expect(limited.headers.get("retry-after")).toBe("30");

      h.geminiGenerate.mockResolvedValueOnce({ text: "Hello! How can I help?" });
      const ok = await POST(
        post({
          messages: [
            { role: "assistant", content: "Hi!" },
            { role: "user", content: "hi" },
          ],
        }),
      );
      expect(await ok.json()).toMatchObject({
        success: true,
        data: { reply: "Hello! How can I help?" },
      });
      expect(h.geminiGenerate.mock.calls[0]![0].contents).toHaveLength(1); // greeting dropped
    } finally {
      delete process.env.GEMINI_API_KEY;
    }
  });
});
