import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { CarEditor } from "@/components/admin/cars/car-editor";
import { requireAdmin } from "@/lib/admin-session";
import { getCloudinaryConfig } from "@/lib/cloudinary";
import { getSiteSettings } from "@/lib/site-settings";
import { countOpenTestDrives, getAdminCar } from "@/services/admin-cars";
import { getPublicationIssues } from "@/validations/car";

export const metadata: Metadata = { title: "Edit vehicle" };

/** Edit a listing, change its status, preview or delete it (FR-ADM-004 to 012, 014). */
export default function EditCarPage({ params }: PageProps<"/admin/cars/[id]">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <EditCar params={params} />
    </Suspense>
  );
}

async function EditCar({ params }: { params: PageProps<"/admin/cars/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/cars/${id}`);
  const [car, settings, openTestDrives] = await Promise.all([
    getAdminCar(id),
    getSiteSettings(),
    countOpenTestDrives(id),
  ]);

  if (!car) {
    return (
      <>
        <AdminPageHeader title="Listing not found" description="It may have been deleted." />
        <Link href="/admin/cars" className="text-electric-400 hover:underline">
          Back to vehicles
        </Link>
      </>
    );
  }

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-text-subtle mb-2 text-sm">
        <Link href="/admin/cars" className="hover:text-text">
          Vehicles
        </Link>{" "}
        / <span className="text-text-muted">Edit</span>
      </nav>
      <AdminPageHeader title={car.title} />
      {/* A new version (after a save or status change) remounts the editor with fresh values. */}
      <CarEditor
        key={car.updatedAt}
        car={car}
        regional={settings.regional}
        uploadsEnabled={getCloudinaryConfig() !== null}
        openTestDrives={openTestDrives}
        publicationIssues={getPublicationIssues(car)}
      />
    </>
  );
}
