"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { ADMIN_LOGIN, safeAdminPath } from "@/lib/session-config";
import { log } from "@/lib/logger";

/** Sign-in and sign-out (FR-AUTH-001, 006, 009, UC-08). */

export type SignInState = { error: string | null; email: string };

/** One message for every credential failure, so it never reveals whether an email exists. */
const GENERIC_FAILURE = "That email and password combination didn't work. Please try again.";
const TOO_MANY = "Too many failed attempts. Please wait 15 minutes and try again.";
const UNAVAILABLE = "Sign-in is unavailable right now. Please try again shortly.";

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").slice(0, 254);
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: safeAdminPath(formData.get("from")),
    });
  } catch (error) {
    // A successful sign-in throws Next's redirect; let it through.
    if (!(error instanceof AuthError)) throw error;
    if (error.type === "CredentialsSignin") {
      const code = (error as AuthError & { code?: string }).code;
      return { error: code === "rate_limited" ? TOO_MANY : GENERIC_FAILURE, email };
    }
    log.error("auth.sign_in_error", { type: error.type });
    return { error: UNAVAILABLE, email };
  }
  return { error: null, email };
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: ADMIN_LOGIN });
}
