/**
 * Provider-neutral analytics (SRS 7.5). Events never carry names, emails, phone numbers
 * or message text. With no provider attached to window.cdAnalytics, events are discarded;
 * the provider is an open decision (SRS 17.2).
 */

export type AnalyticsEvents = {
  view_car: { carId: string; brand?: string; priceBand?: string };
  search_inventory: { filters: string[]; resultCount: number };
  add_to_compare: { carId: string };
  remove_from_compare: { carId: string };
  add_favourite: { carId: string };
  remove_favourite: { carId: string };
  submit_enquiry: { type: "vehicle" | "general"; carId?: string };
  request_test_drive: { carId: string };
  click_whatsapp: { pageType: string; carId?: string };
  click_phone: { pageType: string; carId?: string };
};

export type AnalyticsEventName = keyof AnalyticsEvents;

declare global {
  interface Window {
    cdAnalytics?: (name: string, properties: Record<string, unknown>) => void;
  }
}

export function track<N extends AnalyticsEventName>(name: N, properties: AnalyticsEvents[N]): void {
  if (typeof window === "undefined") return;
  try {
    window.cdAnalytics?.(name, properties);
  } catch {
    // Analytics must never break the page.
  }
}

/** Order-of-magnitude price band in any currency, e.g. "1000000-10000000" (view_car). */
export function priceBand(price: number | undefined): string | undefined {
  if (price === undefined || price < 0) return undefined;
  const lower = price < 1 ? 0 : 10 ** Math.floor(Math.log10(price));
  return `${lower}-${Math.max(lower * 10, 1)}`;
}
