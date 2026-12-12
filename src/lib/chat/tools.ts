import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { BODY_TYPES, CONDITIONS, FUEL_TYPES, RATE_LIMITS, TRANSMISSIONS } from "@/config/constants";
import { carHref, inventoryHref, INVENTORY_SORTS, type InventorySort } from "@/config/inventory";
import { formatMileage, formatPrice } from "@/lib/format";
import { notifyEnquiry, notifyTestDrive } from "@/lib/lead-notifications";
import { log } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { bookableDates, formatSlotTime, isDateString, slotsForDate } from "@/lib/test-drive-slots";
import { getCarBySlug } from "@/services/car-detail";
import type { PublicCarSummary } from "@/services/cars";
import { getStockOverview, searchStockByColour } from "@/services/chat-stock";
import { searchInventory } from "@/services/inventory";
import {
  createEnquiry,
  createTestDriveRequest,
  isCarAvailableForTestDrive,
} from "@/services/leads";
import { enquiryInputSchema, testDriveInputSchema } from "@/validations/lead";
import type { SiteSettings } from "@/validations/site-settings";

/**
 * The chat assistant's tools. Each one is a thin wrapper over the services the website
 * itself uses, so the assistant sees the same inventory, the same test-drive slots and
 * the same lead rules (validation, duplicate detection, notifications) as the forms.
 * Tool input comes from the model, so it is validated with Zod before anything runs.
 */

export type ChatContext = {
  settings: SiteSettings;
  now: Date;
  /** Client IP, used to share the public-form rate limit when a lead is saved. */
  ip: string;
  requestId: string;
};

export type ChatTool<S extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  schema: S;
  run: (input: z.output<S>, ctx: ChatContext) => Promise<unknown>;
};

const defineTool = <S extends z.ZodType>(tool: ChatTool<S>) => tool as unknown as ChatTool;

const SEARCH_LIMIT = 6;

function summarize(car: PublicCarSummary & { colour?: string }, settings: SiteSettings) {
  const { regional } = settings;
  return {
    title: car.title,
    slug: car.slug,
    url: carHref(car.slug),
    status: car.status,
    ...(car.price !== undefined && { price: formatPrice(car.price, regional) }),
    ...(car.year !== undefined && { year: car.year }),
    ...(car.mileage !== undefined && {
      mileage: formatMileage(car.mileage, regional.mileageUnit, regional.locale),
    }),
    ...(car.condition && { condition: car.condition }),
    ...(car.fuelType && { fuel: car.fuelType }),
    ...(car.transmission && { transmission: car.transmission }),
    ...(car.bodyType && { body: car.bodyType }),
    ...(car.colour && { colour: car.colour }),
  };
}

/** Colour words (English and Roman Urdu) mapped to the English word stored in listings. */
const COLOUR_WORDS: Record<string, string> = {
  black: "black",
  kala: "black",
  kaala: "black",
  kali: "black",
  kaali: "black",
  white: "white",
  safaid: "white",
  safed: "white",
  sufaid: "white",
  sufed: "white",
  red: "red",
  laal: "red",
  lal: "red",
  blue: "blue",
  neela: "blue",
  nila: "blue",
  neeli: "blue",
  grey: "grey",
  gray: "grey",
  surmai: "grey",
  silver: "silver",
  chandi: "silver",
  green: "green",
  hara: "green",
  sabz: "green",
  yellow: "yellow",
  peela: "yellow",
  pila: "yellow",
  orange: "orange",
  narangi: "orange",
  gold: "gold",
  sunehra: "gold",
  brown: "brown",
  bhoora: "brown",
  purple: "purple",
  violet: "violet",
  jamni: "purple",
  pearl: "pearl",
  beige: "beige",
  khaki: "khaki",
  sand: "sand",
};

/** Pulls a colour word out of free-text keywords so it becomes a colour filter. */
export function splitColour(keywords?: string): { keywords?: string; colour?: string } {
  if (!keywords) return {};
  let colour: string | undefined;
  const rest = keywords
    .split(/\s+/)
    .filter((word) => {
      const hit = COLOUR_WORDS[word.toLowerCase().replace(/[^a-z]/g, "")];
      if (hit && !colour) colour = hit;
      return !hit && !/^(colou?r|rang|color)$/i.test(word);
    })
    .join(" ")
    .trim();
  return { keywords: rest || undefined, colour };
}

const searchSchema = z.object({
  keywords: z
    .string()
    .max(80)
    .optional()
    .describe("Make, model or other words to match, e.g. 'Toyota Corolla' or 'Civic'"),
  min_price: z.number().int().min(0).optional().describe("Lowest price, in whole currency units"),
  max_price: z.number().int().min(0).optional().describe("Highest price, in whole currency units"),
  min_year: z.number().int().min(1950).max(2100).optional(),
  max_year: z.number().int().min(1950).max(2100).optional(),
  max_mileage: z.number().int().min(0).optional(),
  fuel_type: z.enum(FUEL_TYPES).optional(),
  transmission: z.enum(TRANSMISSIONS).optional(),
  body_type: z.enum(BODY_TYPES).optional(),
  condition: z.enum(CONDITIONS).optional(),
  colour: z
    .string()
    .trim()
    .max(30)
    .optional()
    .describe("Exterior colour in English, one word, e.g. 'black', 'white', 'red', 'grey'"),
  sort: z
    .enum(Object.keys(INVENTORY_SORTS) as [InventorySort, ...InventorySort[]])
    .optional()
    .describe("newest (default), price_asc or price_desc"),
});

const searchInventoryTool = defineTool({
  name: "search_inventory",
  description:
    "Search the dealership's live stock. Returns up to 6 matching cars with price, year, " +
    "mileage and a page link, plus the total and a link to see every match on the website. " +
    "Filters can be combined, including colour. Call it whenever the customer asks what " +
    "is available; never guess stock. If it returns nothing, call get_stock_overview to " +
    "see what we do have before answering.",
  schema: searchSchema,
  async run(input, { settings }) {
    const split = splitColour(input.keywords?.trim());
    const colour = input.colour?.trim()
      ? (COLOUR_WORDS[input.colour.trim().toLowerCase()] ?? input.colour.trim())
      : split.colour;
    const query = {
      q: split.keywords,
      brands: [],
      bodyTypes: input.body_type ? [input.body_type] : [],
      fuelTypes: input.fuel_type ? [input.fuel_type] : [],
      transmissions: input.transmission ? [input.transmission] : [],
      conditions: input.condition ? [input.condition] : [],
      statuses: [],
      minPrice: input.min_price,
      maxPrice: input.max_price,
      minYear: input.min_year,
      maxYear: input.max_year,
      maxMileage: input.max_mileage,
      sort: input.sort ?? "newest",
      page: 1,
      pageSize: SEARCH_LIMIT,
    } satisfies Parameters<typeof searchInventory>[0];
    const show = settings.inventory.showSoldListings;
    const result = colour
      ? await searchStockByColour(query, colour, show)
      : await searchInventory(query, show);
    if (result.total === 0) {
      return {
        total: 0,
        ...(colour && { colour_searched: colour }),
        note:
          "Nothing matches exactly. Tell the visitor that, then offer the closest options " +
          "from what_we_have (for example the cheapest cars or the colours we stock).",
        what_we_have: await stockSnapshot(settings),
      };
    }
    return {
      total: result.total,
      ...(colour && { colour_searched: colour }),
      cars: result.cars.map((car) => summarize(car, settings)),
      see_all_url: inventoryHref({
        query: query.q,
        bodyType: query.bodyTypes,
        fuelType: query.fuelTypes,
        transmission: query.transmissions,
        condition: query.conditions,
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
        minYear: query.minYear,
        maxYear: query.maxYear,
        maxMileage: query.maxMileage,
        sort: query.sort === "newest" ? undefined : query.sort,
      }),
    };
  },
});

/** The stock overview in the compact shape the model reads (tool result and prompt). */
export async function stockSnapshot(settings: SiteSettings) {
  const o = await getStockOverview(settings.inventory.showSoldListings);
  const price = (n?: number) => (n === undefined ? undefined : formatPrice(n, settings.regional));
  return {
    total_cars: o.total,
    by_status: o.byStatus,
    price_range: { from: price(o.priceMin), to: price(o.priceMax) },
    year_range: { from: o.yearMin, to: o.yearMax },
    brands: o.brands,
    body_types: o.bodyTypes,
    fuel_types: o.fuelTypes,
    transmissions: o.transmissions,
    colours: o.colours,
    cheapest_available: o.cheapest.map((c) => ({
      title: c.title,
      url: carHref(c.slug),
      price: price(c.price),
      year: c.year,
      colour: c.colour,
    })),
    inventory_url: inventoryHref({}),
  };
}

const stockOverviewTool = defineTool({
  name: "get_stock_overview",
  description:
    "A summary of our whole stock: how many cars, the price and year range, and which " +
    "brands, body types, fuel types, transmissions and colours we have (with counts), " +
    "plus the cheapest available cars. Use it for general questions ('what do you have?', " +
    "'which colours?', 'cheapest car?') and whenever a search finds nothing.",
  schema: z.object({}),
  run: (_input, { settings }) => stockSnapshot(settings),
});

const slugSchema = z.string().trim().min(1).max(200).describe("The car's slug from search results");

/** Finds a public car by slug, following a renamed slug once. */
async function findCar(slug: string, settings: SiteSettings) {
  const show = settings.inventory.showSoldListings;
  let lookup = await getCarBySlug(slug, show);
  if (lookup.kind === "redirect") lookup = await getCarBySlug(lookup.slug, show);
  return lookup.kind === "found" ? lookup.car : null;
}

const getCarDetailsTool = defineTool({
  name: "get_car_details",
  description:
    "Full details of one car: specification, features, description, status and price. " +
    "Use the slug from search_inventory.",
  schema: z.object({ slug: slugSchema }),
  async run({ slug }, { settings }) {
    const car = await findCar(slug, settings);
    if (!car) return { error: "No car with that slug is listed. Search the inventory again." };
    return {
      ...summarize(car, settings),
      ...(car.engine && { engine: car.engine }),
      ...(car.engineCapacityCc && { engine_cc: car.engineCapacityCc }),
      ...(car.drivetrain && { drivetrain: car.drivetrain }),
      ...(car.exteriorColour && { colour: car.exteriorColour }),
      ...(car.seats && { seats: car.seats }),
      ...(car.features.length > 0 && { features: car.features.slice(0, 25) }),
      ...(car.description && { description: car.description.slice(0, 800) }),
      test_drives_available: car.status === "Available",
    };
  },
});

const getSlotsTool = defineTool({
  name: "get_test_drive_slots",
  description:
    "Test-drive availability for one car. Without a date it lists the dates that have " +
    "free slots; with a date (YYYY-MM-DD, business timezone) it lists that day's slots. " +
    "Only offer times this tool returns, and pass a slot's `start` value to save_lead.",
  schema: z.object({
    car_slug: slugSchema,
    date: z.string().optional().describe("YYYY-MM-DD"),
  }),
  async run({ car_slug, date }, { settings, now }) {
    const car = await findCar(car_slug, settings);
    if (!car || !(await isCarAvailableForTestDrive(car.id))) {
      return { error: "Test drives are not available for this car." };
    }
    const { timezone, locale } = settings.regional;
    const policy = settings.testDrivePolicy;
    if (!date) {
      return { timezone, dates: bookableDates(policy, timezone, now).slice(0, 14) };
    }
    if (!isDateString(date)) return { error: "Use a date in YYYY-MM-DD format." };
    const slots = slotsForDate(policy, timezone, date, now).map((s) => ({
      start: s.start,
      time: formatSlotTime(s.start, locale, timezone),
    }));
    return slots.length
      ? { timezone, date, slots }
      : { timezone, date, slots, note: "No free slots on that date. Offer another date." };
  },
});

const LEAD_KINDS = ["test_drive", "callback", "enquiry"] as const;

const saveLeadSchema = z.object({
  kind: z
    .enum(LEAD_KINDS)
    .describe("test_drive needs car_slug and requested_at; callback and enquiry do not"),
  name: z.string().describe("The customer's name"),
  phone: z.string().describe("The customer's mobile number as they typed it"),
  email: z.string().optional().describe("Only if the customer offered it"),
  car_slug: z.string().optional().describe("The car this is about, if any"),
  requested_at: z
    .string()
    .optional()
    .describe("For test_drive: the exact `start` of a slot from get_test_drive_slots"),
  message: z
    .string()
    .max(1500)
    .optional()
    .describe("A short summary of what the customer wants, in English"),
});

type SaveResult = { ok: true; reference: string; status: string } | { ok: false; error: string };

const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Please check the details.";

const saveLeadTool = defineTool({
  name: "save_lead",
  description:
    "Send the customer's request to the sales team: a test-drive request, a callback " +
    "request or a general enquiry. Only call it after the customer has given their name " +
    "and phone number and agreed to be contacted.",
  schema: saveLeadSchema,
  async run(input, { settings, now, ip, requestId }): Promise<SaveResult> {
    const car = input.car_slug ? await findCar(input.car_slug, settings) : null;
    if (input.car_slug && !car) return { ok: false, error: "That car is no longer listed." };

    const limit = await rateLimit("form:chatbot", ip, RATE_LIMITS.publicForm);
    if (!limit.ok) {
      return { ok: false, error: "Too many requests sent. Ask the customer to call instead." };
    }
    const context = { defaultCountry: settings.regional.defaultCountry, requireConsent: false };
    const notifyLater = (task: () => Promise<void>) =>
      after(() =>
        task().catch((error: unknown) =>
          log.error("chat.notification_failed", { requestId, error }),
        ),
      );

    if (input.kind === "test_drive") {
      if (!car) return { ok: false, error: "A test drive needs car_slug." };
      const parsed = testDriveInputSchema(context).safeParse({
        carId: car.id,
        name: input.name,
        phone: input.phone,
        email: input.email ?? "",
        requestedAt: input.requested_at,
        consent: true,
      });
      if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
      const result = await createTestDriveRequest(parsed.data, settings, now, "chatbot");
      if (result.kind === "rejected") return { ok: false, error: result.message };
      if (!result.duplicate && result.carSnapshot) {
        const snapshot = result.carSnapshot;
        notifyLater(() =>
          notifyTestDrive(
            {
              name: parsed.data.name,
              email: parsed.data.email || undefined,
              phone: parsed.data.phone,
              requestedAt: parsed.data.requestedAt,
              timezone: settings.regional.timezone,
              carSnapshot: snapshot,
            },
            settings,
          ),
        );
      }
      log.info("chat.lead_saved", { requestId, kind: input.kind, duplicate: result.duplicate });
      return { ok: true, reference: result.id.slice(-6).toUpperCase(), status: "Pending" };
    }

    const label = input.kind === "callback" ? "Callback requested" : "Enquiry";
    const summary = input.message?.trim();
    const parsed = enquiryInputSchema(context).safeParse({
      type: car ? "vehicle" : "general",
      ...(car && { carId: car.id }),
      source: "contact_page", // replaced below; the public schema does not accept "chatbot"
      name: input.name,
      phone: input.phone,
      email: input.email ?? "",
      message: `${label} via the chat assistant.${summary ? `\n\n${summary}` : ""}`,
      consent: true,
    });
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    if (!parsed.data.phone) return { ok: false, error: "A phone number is required." };
    const lead = { ...parsed.data, source: "chatbot" as const };
    const result = await createEnquiry(lead, settings, now);
    if (result.kind === "rejected") return { ok: false, error: result.message };
    if (!result.duplicate) {
      notifyLater(() =>
        notifyEnquiry(
          {
            type: lead.type,
            name: lead.name,
            email: lead.email || undefined,
            phone: lead.phone,
            message: lead.message,
            carSnapshot: result.carSnapshot,
          },
          settings,
        ),
      );
    }
    log.info("chat.lead_saved", { requestId, kind: input.kind, duplicate: result.duplicate });
    return { ok: true, reference: result.id.slice(-6).toUpperCase(), status: "New" };
  },
});

export const CHAT_TOOLS: ChatTool[] = [
  searchInventoryTool,
  stockOverviewTool,
  getCarDetailsTool,
  getSlotsTool,
  saveLeadTool,
];

/** JSON Schema for a tool's input, in the plain form both providers accept. */
export function toolInputSchema(tool: ChatTool): Record<string, unknown> {
  const schema = z.toJSONSchema(tool.schema, { io: "input" }) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

/**
 * Runs a tool call from the model and returns its result as JSON text. Problems are
 * returned to the model as `{ error }` so it can recover or apologise; they never throw.
 */
export async function runTool(
  name: string,
  rawInput: unknown,
  ctx: ChatContext,
  tools: ChatTool[] = CHAT_TOOLS,
): Promise<string> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return JSON.stringify({ error: `Unknown tool: ${name}` });
  const input = tool.schema.safeParse(rawInput ?? {});
  if (!input.success) {
    return JSON.stringify({ error: `Invalid input: ${firstIssue(input.error)}` });
  }
  try {
    return JSON.stringify(await tool.run(input.data, ctx));
  } catch (error) {
    log.error("chat.tool_failed", { requestId: ctx.requestId, tool: name, error });
    return JSON.stringify({ error: "That lookup failed. Apologise and suggest calling us." });
  }
}
