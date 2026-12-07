import type { SiteSettings } from "@/validations/site-settings";

/**
 * Test-drive slots (FR-TD-003, BR-008). Pure functions shared by the slots endpoint and
 * the submission check, so the picker offers exactly the slots the server accepts.
 * All wall-clock times are in the business timezone; instants are UTC.
 */

export type TestDrivePolicy = SiteSettings["testDrivePolicy"];
export type Slot = { start: string; minutes: number };

/** "HH:MM" to minutes after midnight (kept local so client bundles stay small). */
function minutesOfDay(time: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function isDateString(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y = 0, m = 0, d = 0] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function utcMidnight(date: string): number {
  const [y = 0, m = 0, d = 0] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  return new Date(utcMidnight(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday, matching testDrivePolicy.workingDays. */
export function weekdayOf(date: string): number {
  return new Date(utcMidnight(date)).getUTCDay();
}

/** The calendar date (YYYY-MM-DD) of an instant in a timezone. */
export function localDateOf(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

/** Minutes the timezone is ahead of UTC at an instant. */
function offsetMinutes(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((wall - Math.floor(instant / 60_000) * 60_000) / 60_000);
}

/** The UTC instant of a wall-clock time (minutes after midnight) on a date in a timezone. */
export function zonedTimeToUtc(date: string, minutes: number, timeZone: string): Date {
  const wall = utcMidnight(date) + minutes * 60_000;
  const first = wall - offsetMinutes(wall, timeZone) * 60_000;
  // Second pass corrects for an offset change (daylight saving) between the guess and the result.
  const second = wall - offsetMinutes(first, timeZone) * 60_000;
  return new Date(second);
}

/**
 * Slots on one date: working day, within opening hours, at least minNoticeHours from
 * now and no more than maxAdvanceDays ahead. Each slot fits entirely within the day.
 */
export function slotsForDate(
  policy: TestDrivePolicy,
  timeZone: string,
  date: string,
  now: Date,
): Slot[] {
  if (!isDateString(date) || !policy.workingDays.includes(weekdayOf(date))) return [];

  const today = localDateOf(now, timeZone);
  if (date < today || date > addDays(today, policy.maxAdvanceDays)) return [];

  const earliest = now.getTime() + policy.minNoticeHours * 3_600_000;
  const open = minutesOfDay(policy.startTime);
  const close = minutesOfDay(policy.endTime);
  const slots: Slot[] = [];
  for (let m = open; m + policy.slotMinutes <= close; m += policy.slotMinutes) {
    const start = zonedTimeToUtc(date, m, timeZone);
    if (start.getTime() >= earliest) slots.push({ start: start.toISOString(), minutes: m });
  }
  return slots;
}

/** Dates (YYYY-MM-DD) from today that have at least one slot. */
export function bookableDates(policy: TestDrivePolicy, timeZone: string, now: Date): string[] {
  const today = localDateOf(now, timeZone);
  const dates: string[] = [];
  for (let i = 0; i <= policy.maxAdvanceDays; i++) {
    const date = addDays(today, i);
    if (slotsForDate(policy, timeZone, date, now).length > 0) dates.push(date);
  }
  return dates;
}

/** Server check (BR-008): the instant must be exactly one of the offered slots. */
export function isValidSlot(
  requestedAt: Date,
  policy: TestDrivePolicy,
  timeZone: string,
  now: Date,
): boolean {
  if (Number.isNaN(requestedAt.getTime())) return false;
  const iso = requestedAt.toISOString();
  return slotsForDate(policy, timeZone, localDateOf(requestedAt, timeZone), now).some(
    (s) => s.start === iso,
  );
}

/** "Mon 14 Dec" style label for a date, in the visitor's locale. */
export function formatSlotDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(utcMidnight(date)));
}

/** Slot time label in the business timezone, in the site locale. */
export function formatSlotTime(start: string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(start));
}
