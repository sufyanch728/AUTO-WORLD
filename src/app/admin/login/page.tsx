import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentAdmin } from "@/lib/admin-session";
import { safeAdminPath } from "@/lib/session-config";
import { getSiteSettings } from "@/lib/site-settings";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  changed: "Your password was changed. Please sign in with your new password.",
  expired: "Your session ended. Please sign in again.",
};

/** Administrator sign-in (FR-AUTH-001, UC-08). There is no sign-up (FR-AUTH-008). */
export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { identity } = await getSiteSettings();
  return (
    <main className="relative flex flex-1 items-center justify-center px-4 py-16">
      <div aria-hidden className="bg-hero-glow pointer-events-none absolute inset-0 opacity-60" />
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="border-line bg-ink-900/90 rounded-card relative w-full max-w-md border p-8 shadow-2xl backdrop-blur">
        <p className="text-electric-300 text-xs font-semibold tracking-[0.25em] uppercase">
          {identity.dealershipName}
        </p>
        <h1 className="mt-2 text-2xl font-bold">Admin sign in</h1>
        <p className="text-text-muted mt-1 mb-8 text-sm">For dealership staff only.</p>
        <Suspense fallback={<FormSkeleton />}>
          <LoginGate searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginGate({
  searchParams,
}: {
  searchParams: PageProps<"/admin/login">["searchParams"];
}) {
  const params = await searchParams;
  const from = typeof params.from === "string" ? safeAdminPath(params.from) : undefined;
  if (await getCurrentAdmin()) redirect(from ?? "/admin");
  const reason = typeof params.reason === "string" ? NOTICES[params.reason] : undefined;
  // Errors reported by Auth.js's own endpoint, kept as generic as the form's (FR-AUTH-009).
  const error =
    params.error === undefined
      ? undefined
      : params.code === "rate_limited"
        ? "Too many failed attempts. Please wait 15 minutes and try again."
        : params.error === "CredentialsSignin"
          ? "That email and password combination didn't work. Please try again."
          : "Sign-in is unavailable right now. Please try again shortly.";
  return <LoginForm from={from} notice={reason} initialError={error} />;
}

function FormSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="h-13 rounded-full" />
    </div>
  );
}
