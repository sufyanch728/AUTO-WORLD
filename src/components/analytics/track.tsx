"use client";

import { useEffect } from "react";
import { track, type AnalyticsEventName, type AnalyticsEvents } from "@/lib/analytics";

/** Emits an analytics event when shown, and again if its properties change (SRS 7.5). */
export function TrackEvent<N extends AnalyticsEventName>({
  name,
  properties,
}: {
  name: N;
  properties: AnalyticsEvents[N];
}) {
  const key = JSON.stringify(properties);
  useEffect(() => {
    track(name, JSON.parse(key) as AnalyticsEvents[N]);
  }, [name, key]);
  return null;
}

/** A link that reports a click_whatsapp or click_phone event. */
export function TrackedAnchor({
  event,
  pageType,
  carId,
  ...props
}: React.ComponentProps<"a"> & {
  event: "click_whatsapp" | "click_phone";
  pageType: string;
  carId?: string;
}) {
  return (
    <a
      {...props}
      onClick={(e) => {
        track(event, { pageType, ...(carId && { carId }) });
        props.onClick?.(e);
      }}
    />
  );
}
