/** Display formatting in the site's currency, locale and mileage unit (SRS 8.3.4, FR-SET-002). */

type Regional = { currency: string; locale: string };

/** Whole units of the site currency, e.g. "Rs 7,250,000" for PKR in en-PK. */
export function formatPrice(price: number, { currency, locale }: Regional): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${currency} ${Math.round(price).toLocaleString("en")}`;
  }
}

export function formatNumber(value: number, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  } catch {
    return Math.round(value).toLocaleString("en");
  }
}

/** "18,500 km" or "11,500 mi". */
export function formatMileage(value: number, unit: "km" | "mi", locale: string): string {
  return `${formatNumber(value, locale)} ${unit}`;
}

/**
 * A date and time in the business timezone and locale (FR-SET-004: all date display).
 * `style` "date" omits the time.
 */
export function formatDateTime(
  value: string | Date,
  { locale, timezone }: { locale: string; timezone: string },
  style: "datetime" | "date" | "short" = "datetime",
): string {
  const options: Intl.DateTimeFormatOptions =
    style === "date"
      ? { dateStyle: "medium" }
      : style === "short"
        ? { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
        : { dateStyle: "medium", timeStyle: "short" };
  const date = typeof value === "string" ? new Date(value) : value;
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: timezone }).format(date);
  } catch {
    return date.toISOString();
  }
}
