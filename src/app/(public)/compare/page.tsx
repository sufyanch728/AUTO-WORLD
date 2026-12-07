import type { Metadata } from "next";
import { Suspense } from "react";
import { CompareSkeleton, CompareView } from "@/components/cars/compare-view";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { COMPARE_MAX } from "@/config/constants";

export const metadata: Metadata = {
  title: "Compare cars",
  description: `Compare up to ${COMPARE_MAX} cars side by side.`,
  alternates: { canonical: "/compare" },
  // Each visitor's comparison is their own; keep the variants out of search results.
  robots: { index: false, follow: true },
};

/** Vehicle comparison (FR-COMP-001 to 006). The slugs in the URL make it shareable. */
export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <>
      <PageHeader
        title="Compare cars"
        description={`Line up to ${COMPARE_MAX} cars and see their key specifications side by side.`}
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Compare" }]}
      />
      <Container className="py-10 sm:py-12">
        <Suspense fallback={<CompareSkeleton />}>
          <CompareView searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}
