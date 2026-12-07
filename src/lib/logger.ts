/**
 * Structured server logs (SRS 13.2): one JSON line per event with timestamp, severity,
 * event name and, where there is one, the request ID. Hosting log drains and monitoring
 * services can filter on these fields.
 *
 * Never pass passwords, tokens, secrets or customer contact details and messages. Error
 * messages are scrubbed as a second line of defence, because database errors can quote
 * the values that caused them.
 */

export type LogLevel = "info" | "warn" | "error";

export type LogFields = {
  requestId?: string;
  /** Logged as name and scrubbed message (plus stack outside production). */
  error?: unknown;
  [key: string]: unknown;
};

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const PHONE = /\+?\d[\d\s().-]{7,}\d/g;
const DUPLICATE_KEY = /dup key: \{.*?\}/g;
const CREDENTIALS_IN_URL = /\/\/[^/\s:@]+:[^/\s@]+@/g;

/** Removes personal data and credentials that may appear inside an error message. */
export function scrub(text: string): string {
  return text
    .replace(CREDENTIALS_IN_URL, "//[credentials]@")
    .replace(DUPLICATE_KEY, "dup key: {[redacted]}")
    .replace(EMAIL, "[email]")
    .replace(PHONE, "[number]");
}

function describeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: scrub(error.message),
      ...(process.env.NODE_ENV !== "production" && error.stack && { stack: scrub(error.stack) }),
    };
  }
  return { message: scrub(String(error)) };
}

export function formatLogEntry(
  level: LogLevel,
  event: string,
  fields: LogFields = {},
  now = new Date(),
) {
  const { error, ...rest } = fields;
  return {
    timestamp: now.toISOString(),
    level,
    // Dotted snake_case names ("admin.car_update_failed") are easy to filter on.
    event: event.trim().replace(/[\s-]+/g, "_"),
    ...rest,
    ...(error !== undefined && { error: describeError(error) }),
  };
}

const RANK: Record<LogLevel, number> = { info: 0, warn: 1, error: 2 };

/** LOG_LEVEL sets the lowest severity written (default info). */
function minimumLevel(): LogLevel {
  const configured = process.env.LOG_LEVEL?.trim().toLowerCase();
  return configured === "warn" || configured === "error" ? configured : "info";
}

function write(level: LogLevel, event: string, fields?: LogFields) {
  if (RANK[level] < RANK[minimumLevel()]) return;
  const line = JSON.stringify(formatLogEntry(level, event, fields));
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, fields?: LogFields) => write("info", event, fields),
  warn: (event: string, fields?: LogFields) => write("warn", event, fields),
  error: (event: string, fields?: LogFields) => write("error", event, fields),
};
