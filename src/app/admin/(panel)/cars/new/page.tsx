import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { CarEditor } from "@/components/admin/cars/car-editor";
import { requireAdmin } from "@/lib/admin-session";
import { getCloudinaryConfig } from "@/lib/cloudinary";
import { getSiteSettings } from "@/lib/site-settings";

export const metadata: Metadata = { title: "Add vehicle" };

/** FR-ADM-003: new listings start as Draft; only the title is needed to save one. */
export default function NewCarPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <NewCar />
    </Suspense>
  );
}

async function NewCar() {
  await requireAdmin("/admin/cars/new");
  const settings = await getSiteSettings();
  return (
    <>
      <AdminPageHeader
        title="Add vehicle"
        description="Saved as a draft. Nothing is public until you publish it."
      />
      <CarEditor
        car={null}
        regional={settings.regional}
        uploadsEnabled={getCloudinaryConfig() !== null}
      />
    </>
  );
}
