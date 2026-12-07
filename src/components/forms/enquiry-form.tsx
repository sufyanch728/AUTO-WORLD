"use client";

import { Button } from "@/components/ui/button";
import { SPAM_FIELDS, LEAD_ENDPOINTS } from "@/config/forms";
import { track } from "@/lib/analytics";
import { ConsentField } from "./consent";
import { FormAlert, Honeypot, TextAreaField, TextField } from "./fields";
import { FormSuccess } from "./form-success";
import { Turnstile } from "./turnstile";
import { usePublicForm } from "./use-public-form";

/**
 * Vehicle enquiry on the detail page and general enquiry on the Contact page
 * (FR-ENQ-001, 002, 004; UC-02). Validated again on the server.
 */
export function EnquiryForm({
  car,
  requireConsent,
  dealershipName,
}: {
  /** Present for a vehicle enquiry. */
  car?: { id: string; title: string };
  requireConsent: boolean;
  dealershipName: string;
}) {
  const { formRef, status, fieldErrors, formError, submit } = usePublicForm(
    LEAD_ENDPOINTS.enquiries,
  );
  const type = car ? "vehicle" : "general";

  if (status === "success") {
    return (
      <FormSuccess title="Thanks – your message has been sent">
        We&apos;ve received your enquiry{car ? ` about the ${car.title}` : ""} and will get back to
        you as soon as we can.
      </FormSuccess>
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const ok = await submit({
      type,
      source: car ? "vehicle_detail" : "contact_page",
      ...(car && { carId: car.id }),
      name: data.get("name"),
      email: data.get("email"),
      phone: data.get("phone"),
      message: data.get("message"),
      consent: data.get("consent") === "true",
    });
    if (ok) track("submit_enquiry", { type, carId: car?.id });
  }

  const contactError = fieldErrors.email === "Enter an email address or a phone number";

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="relative space-y-4">
      {formError && <FormAlert>{formError}</FormAlert>}
      {fieldErrors.carId && !formError?.includes(fieldErrors.carId) && (
        <FormAlert>{fieldErrors.carId}</FormAlert>
      )}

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
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          error={contactError ? undefined : fieldErrors.email}
        />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          maxLength={32}
          error={fieldErrors.phone}
        />
      </div>
      <p className={contactError ? "text-danger -mt-2 text-sm" : "text-text-subtle -mt-2 text-xs"}>
        {contactError ? fieldErrors.email : "Give us an email address, a phone number, or both."}
      </p>
      <TextAreaField
        label="Message"
        name="message"
        required
        minLength={10}
        maxLength={2000}
        rows={5}
        defaultValue={car ? `Hello, I'm interested in the ${car.title}. ` : ""}
        error={fieldErrors.message}
      />
      <ConsentField
        required={requireConsent}
        dealershipName={dealershipName}
        error={fieldErrors.consent}
      />
      <Honeypot name={SPAM_FIELDS.honeypot} />
      <Turnstile />
      <Button type="submit" size="lg" className="w-full" disabled={status === "sending"}>
        {status === "sending" ? "Sending…" : "Send enquiry"}
      </Button>
    </form>
  );
}
