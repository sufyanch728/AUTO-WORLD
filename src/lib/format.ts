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
