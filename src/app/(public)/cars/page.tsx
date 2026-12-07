import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryView } from "@/components/cars/inventory-view";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Cars for sale",
  description: "Browse every car in stock. Search, filter by make, price and year, and compare.",
  // One canonical URL for every filtered view (FR-SEO-004).
  alternates: { canonical: "/cars" },
};

/** Inventory (UC-01). The header is static; results depend on the URL and stream in. */
export default function CarsPage({ searchParams }: PageProps<"/cars">) {
  return (
    <>
      <PageHeader
        title="Cars for sale"
        description="Search our current stock, narrow it down with filters and open any car for full details."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Cars" }]}
      />
      <Container className="py-10 sm:py-12">
        <Suspense fallback={<InventorySkeleton />}>
          <InventoryView searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}

function InventorySkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_1fr] xl:gap-12" aria-hidden>
      <div className="hidden space-y-4 lg:block">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-64" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-10 lg:hidden" />
        <div className="flex justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-10 w-48" />
        </div>
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="border-line rounded-card overflow-hidden border">
              <Skeleton className="aspect-4/3 rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-6 w-32" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
