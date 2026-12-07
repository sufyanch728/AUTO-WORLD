"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import type { ApiResponse } from "@/types/api";

export const PASSWORD_ENDPOINT = "/api/admin/account/password";

export function PasswordForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setFields({});
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(PASSWORD_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data)),
      });
      const json = (await response.json().catch(() => null)) as ApiResponse<unknown> | null;
      if (json?.success) {
        router.replace("/admin/login?reason=changed");
        return;
      }
      if (response.status === 401) {
        router.replace("/admin/login?reason=expired&from=/admin/account");
        return;
      }
      setError(json?.error.message ?? "Something went wrong. Please try again.");
      setFields(json?.error.fields ?? {});
    } catch {
      setError("We couldn't reach the server. Please try again.");
    }
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {error && <FormAlert>{error}</FormAlert>}
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        error={fields.currentPassword}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        error={fields.newPassword}
      />
      <TextField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        error={fields.confirmPassword}
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
