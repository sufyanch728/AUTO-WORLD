import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { SettingsForm } from "@/components/admin/settings/settings-form";
import { requireAdmin } from "@/lib/admin-session";
import { getCloudinaryConfig } from "@/lib/cloudinary";
import { getEditableSettings } from "@/services/admin-settings";

export const metadata: Metadata = { title: "Settings" };

/** Site settings and content (SRS 5.12, FR-SET-001 to 007). */
export default function SettingsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  await requireAdmin("/admin/settings");
  const { settings, updatedAt } = await getEditableSettings();
  return (
    <>
      <AdminPageHeader
        title="Settings"
        description="Dealership details, contact, regional formats and homepage content."
      />
      {/* A saved version remounts the form with the stored values. */}
      <SettingsForm
        key={updatedAt ?? "new"}
        initial={settings}
        updatedAt={updatedAt}
        uploadsEnabled={getCloudinaryConfig() !== null}
      />
    </>
  );
}
