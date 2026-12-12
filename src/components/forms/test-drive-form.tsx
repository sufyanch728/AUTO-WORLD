"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { LEAD_ENDPOINTS, SPAM_FIELDS } from "@/config/forms";
import { track } from "@/lib/analytics";
import { formatSlotDate, formatSlotTime, type Slot } from "@/lib/test-drive-slots";
import type { ApiResponse } from "@/types/api";
import { ConsentField } from "./consent";
import { FormAlert, Honeypot, SelectField, TextField } from "./fields";
import { FormSuccess } from "./form-success";
import { Turnstile } from "./turnstile";
import { usePublicForm } from "./use-public-form";

/**
 * Test-drive request for an Available car (FR-TD-001 to 005, UC-03). Dates and times come
 * from the slots endpoint, so only valid slots are offered; the server checks again,
 * including the car's status at the moment of submission (FR-TD-007).
 */

type DatesData = { timezone: string; dates: string[] };
type SlotsData = { timezone: string; date: string; slots: Slot[] };

const NOT_CONFIRMED =
  "This is a request, not a confirmed booking. We'll contact you to confirm the date and time.";

async function getJson<T>(url: string, signal: AbortSignal): Promise<ApiResponse<T>> {
  const response = await fetch(url, { signal, cache: "no-store" });
  return (await response.json()) as ApiResponse<T>;
}

export function TestDriveForm({
  car,
  locale,
  requireConsent,
  dealershipName,
}: {
  car: { id: string; title: string };
  locale: string;
  requireConsent: boolean;
  dealershipName: string;
}) {
  const { formRef, status, fieldErrors, formError, submit } = usePublicForm(
    LEAD_ENDPOINTS.testDrives,
  );
  const [dates, setDates] = useState<DatesData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<SlotsData | null>(null);
  const [slot, setSlot] = useState("");
  // Dates are loaded once the form comes near the screen, not on every page view: most
  // visitors never scroll this far, and the request would compete with the page's own
  // loading (an API call and a database query per view otherwise).
  const [nearScreen, setNearScreen] = useState(false);

  useEffect(() => {
    const form = formRef.current;
    if (!form || nearScreen) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNearScreen(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(form);
    return () => observer.disconnect();
  }, [formRef, nearScreen]);

  useEffect(() => {
    if (!nearScreen) return;
    const controller = new AbortController();
    getJson<DatesData>(`${LEAD_ENDPOINTS.slots}?carId=${car.id}`, controller.signal)
      .then((res) => {
        if (res.success) setDates(res.data);
        else setLoadError(res.error.message);
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== "AbortError")
          setLoadError("We couldn't load available times. Please try again later.");
      });
    return () => controller.abort();
  }, [car.id, nearScreen]);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    getJson<SlotsData>(`${LEAD_ENDPOINTS.slots}?carId=${car.id}&date=${date}`, controller.signal)
      .then((res) => {
        if (res.success) setSlots(res.data);
        else setLoadError(res.error.message);
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== "AbortError")
          setLoadError("We couldn't load available times. Please try again later.");
      });
    return () => controller.abort();
  }, [car.id, date]);

  if (status === "success") {
    return (
      <FormSuccess title="Request received">
        <p>Thanks – we&apos;ve received your test-drive request for the {car.title}.</p>
        <p className="text-text mt-2 font-medium">{NOT_CONFIRMED}</p>
      </FormSuccess>
    );
  }

  const timezone = slots?.timezone ?? dates?.timezone;
  const daySlots = slots && slots.date === date ? slots.slots : null;
  const loadingSlots = Boolean(date) && daySlots === null && !loadError;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const ok = await submit({
      carId: car.id,
      name: data.get("name"),
      phone: data.get("phone"),
      email: data.get("email"),
      requestedAt: slot,
      consent: data.get("consent") === "true",
    });
    if (ok) track("request_test_drive", { carId: car.id });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="relative space-y-4">
      {/* FR-TD-005: stated before submission too. */}
      <FormAlert tone="info">{NOT_CONFIRMED}</FormAlert>
      {formError && <FormAlert>{formError}</FormAlert>}
      {loadError && !formError && <FormAlert>{loadError}</FormAlert>}

      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        required
        maxLength={100}
        error={fieldErrors.name}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          required
          maxLength={32}
          error={fieldErrors.phone}
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          optional
          hint="We'll email you a copy of your request."
          error={fieldErrors.email}
        />
      </div>

      <SelectField
        label="Preferred date"
        name="date"
        value={date}
        onChange={(e) => {
          setDate(e.target.value);
          setSlot("");
        }}
        disabled={!dates || dates.dates.length === 0}
        required
      >
        <option value="">
          {dates ? (dates.dates.length ? "Choose a date" : "No dates available") : "Loading dates…"}
        </option>
        {dates?.dates.map((d) => (
          <option key={d} value={d}>
            {formatSlotDate(d, locale)}
          </option>
        ))}
      </SelectField>

      {date && (
        <fieldset
          className="space-y-2"
          aria-describedby={fieldErrors.requestedAt ? "f-requestedAt-error" : undefined}
        >
          <legend className="text-sm font-medium">
            Preferred time
            {timezone && <span className="text-text-subtle font-normal"> ({timezone})</span>}
          </legend>
          {loadingSlots ? (
            <p className="text-text-subtle text-sm">Loading times…</p>
          ) : daySlots && daySlots.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {daySlots.map((s) => (
                <label
                  key={s.start}
                  className="border-line has-checked:border-electric-400 has-checked:bg-electric-500/15 has-focus-visible:ring-electric-400/50 hover:border-electric-400/60 cursor-pointer rounded-xl border px-2 py-2.5 text-center text-sm tabular-nums transition-colors has-focus-visible:ring-2"
                >
                  <input
                    type="radio"
                    name="requestedAt"
                    value={s.start}
                    checked={slot === s.start}
                    onChange={() => setSlot(s.start)}
                    className="sr-only"
                  />
                  {formatSlotTime(s.start, locale, timezone ?? "UTC")}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-text-subtle text-sm">
              No times left on this date. Please choose another.
            </p>
          )}
          {fieldErrors.requestedAt && (
            <p id="f-requestedAt-error" className="text-danger text-sm">
              {fieldErrors.requestedAt}
            </p>
          )}
        </fieldset>
      )}

      <ConsentField
        required={requireConsent}
        dealershipName={dealershipName}
        error={fieldErrors.consent}
      />
      <Honeypot name={SPAM_FIELDS.honeypot} />
      <Turnstile />
      <Button type="submit" size="lg" className="w-full" disabled={status === "sending" || !slot}>
        {status === "sending" ? "Sending…" : "Request test drive"}
      </Button>
    </form>
  );
}
