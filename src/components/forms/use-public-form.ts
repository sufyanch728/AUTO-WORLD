"use client";

import { useEffect, useRef, useState } from "react";
import { SPAM_FIELDS } from "@/config/forms";
import type { ApiResponse } from "@/types/api";

/**
 * Sends a public form to its JSON endpoint (FR-ENQ-003 to 010). Adds the spam signals,
 * disables resubmission while sending, and maps server field errors back onto inputs.
 */

export type FormStatus = "idle" | "sending" | "success";

declare global {
  interface Window {
    turnstile?: { reset: (widget?: string) => void };
  }
}

export function usePublicForm<Result = { id: string; status: string }>(endpoint: string) {
  const startedAt = useRef<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const [status, setStatus] = useState<FormStatus>("idle");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  async function submit(payload: Record<string, unknown>): Promise<boolean> {
    // FR-ENQ-009: one request at a time, even if the button is pressed twice before re-rendering.
    if (sending.current) return false;
    sending.current = true;
    setStatus("sending");
    setFormError(null);
    setFieldErrors({});

    const form = formRef.current;
    const extra = form ? new FormData(form) : null;
    const body = {
      ...payload,
      [SPAM_FIELDS.honeypot]: extra?.get(SPAM_FIELDS.honeypot) ?? "",
      [SPAM_FIELDS.startedAt]: startedAt.current ?? Date.now(),
      ...(extra?.get("cf-turnstile-response") && {
        [SPAM_FIELDS.turnstile]: extra.get("cf-turnstile-response"),
      }),
    };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await response.json().catch(() => null)) as ApiResponse<Result> | null;
      if (json?.success) {
        setResult(json.data);
        setStatus("success");
        sending.current = false;
        return true;
      }
      const fields = json?.error.fields ?? {};
      setFieldErrors(fields);
      setFormError(
        json?.error.message ??
          (response.status === 429
            ? "Too many submissions. Please wait a few minutes and try again."
            : "Something went wrong while sending. Please try again."),
      );
      window.turnstile?.reset();
      // Move focus to the first invalid field so keyboard and screen-reader users find it.
      const first = Object.keys(fields)[0];
      if (first) form?.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
    } catch {
      setFormError("We couldn't reach the server. Check your connection and try again.");
    }
    sending.current = false;
    setStatus("idle");
    return false;
  }

  return { formRef, status, fieldErrors, formError, result, submit };
}
