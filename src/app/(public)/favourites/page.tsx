import type { Metadata } from "next";
import { Suspense } from "react";
import { FavouritesSkeleton, FavouritesView } from "@/components/cars/favourites-view";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Favourites",
  description: "Cars you have saved in this browser.",
  alternates: { canonical: "/favourites" },
  robots: { index: false, follow: true },
};

/** Favourites (FR-FAV-001 to 003). */
export default function FavouritesPage({ searchParams }: PageProps<"/favourites">) {
  return (
    <>
      <PageHeader
        title="Favourites"
        description="Cars you've saved. They're kept only in this browser on this device, so they won't appear on your other devices."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Favourites" }]}
      />
      <Container className="py-10 sm:py-12">
        <Suspense fallback={<FavouritesSkeleton />}>
          <FavouritesView searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}
