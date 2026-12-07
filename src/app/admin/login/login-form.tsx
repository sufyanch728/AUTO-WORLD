"use client";

import { useActionState } from "react";
import { FormAlert, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { signInAction, type SignInState } from "../actions";

export function LoginForm({
  from,
  notice,
  initialError,
}: {
  from?: string;
  notice?: string;
  initialError?: string;
}) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInAction, {
    error: initialError ?? null,
    email: "",
  });

  return (
    <form action={action} className="space-y-5">
      {notice && !state.error && <FormAlert tone="info">{notice}</FormAlert>}
      {state.error && <FormAlert>{state.error}</FormAlert>}
      <input type="hidden" name="from" value={from ?? ""} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        required
        defaultValue={state.email}
        autoFocus
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
