import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CarDetailView } from "@/components/cars/car-detail-view";
import { PublicShell } from "@/components/layout/public-shell";
import { Container } from "@/components/ui/container";
import { carHref } from "@/config/inventory";
import { requireAdmin } from "@/lib/admin-session";
import { absoluteUrl } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { getCarPreview } from "@/services/admin-cars";
import { getRelatedCars } from "@/services/car-detail";

/**
 * Admin-only preview of any listing, Draft included, exactly as the public page renders
 * it (FR-ADM-011). Under /admin, so it is never indexed (noindex header and metadata)
 * and needs a valid session.
 */

export const metadata: Metadata = {
  title: "Preview",
  robots: { index: false, follow: false },
};

export default function PreviewPage({ params }: PageProps<"/admin/preview/cars/[id]">) {
  return (
    <Suspense fallback={null}>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({ params }: { params: PageProps<"/admin/preview/cars/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/preview/cars/${id}`);
  const [car, settings] = await Promise.all([getCarPreview(id), getSiteSettings()]);
  // A listing that is not public yet is shown as it will look once published.
  const shown =
    car && (car.status === "Draft" || car.status === "Archived")
      ? { ...car, status: "Available" as const }
      : car;

  return (
    <PublicShell>
      <div
        role="status"
        className="bg-warning text-ink-950 sticky top-0 z-40 px-4 py-2 text-center text-sm font-medium"
      >
        Preview{car ? ` · ${car.status}` : ""} —{" "}
        {car && car.status !== shown?.status
          ? `not public yet; shown as it will look when published.`
          : "forms and buttons are disabled."}{" "}
        <Link href={`/admin/cars/${id}`} className="underline">
          Back to editing
        </Link>
      </div>
      {shown ? (
        <CarDetailView
          car={shown}
          settings={settings}
          related={await getRelatedCars(shown)}
          pageUrl={absoluteUrl(carHref(shown.slug))}
          preview
        />
      ) : (
        <Container className="py-16">
          <p>This listing no longer exists.</p>
        </Container>
      )}
    </PublicShell>
  );
}
