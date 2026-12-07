import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { PASSWORD_MIN_LENGTH } from "@/config/constants";
import { requireAdmin } from "@/lib/admin-session";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Account" };

/** Own account and password change (FR-AUTH-010, UC-08). */
export default function AccountPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const admin = await requireAdmin("/admin/account");
  return (
    <>
      <AdminPageHeader title="Account" />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="border-line bg-ink-900 rounded-card h-fit border p-6">
          <h2 className="text-text-subtle text-xs font-semibold tracking-[0.2em] uppercase">
            Signed in as
          </h2>
          <p className="mt-3 text-lg font-semibold">{admin.name}</p>
          <p className="text-text-muted break-all">{admin.email}</p>
          <p className="text-text-subtle mt-4 text-xs">
            Administrator accounts are created and deactivated with the setup script.
          </p>
        </section>
        <section
          aria-labelledby="pw-title"
          className="border-line bg-ink-900 rounded-card border p-6"
        >
          <h2 id="pw-title" className="text-lg font-semibold">
            Change password
          </h2>
          <p className="text-text-muted mt-1 mb-6 text-sm">
            Use at least {PASSWORD_MIN_LENGTH} characters. You&apos;ll be signed out everywhere and
            asked to sign in again.
          </p>
          <PasswordForm />
        </section>
      </div>
    </>
  );
}
