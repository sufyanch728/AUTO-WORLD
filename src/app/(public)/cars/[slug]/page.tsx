import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { TrackEvent } from "@/components/analytics/track";
import { CarDetailSkeleton, CarDetailView } from "@/components/cars/car-detail-view";
import { publicStatuses } from "@/config/constants";
import { carHref } from "@/config/inventory";
import { priceBand } from "@/lib/analytics";
import { absoluteUrl, carJsonLd, carMetaDescription, carMetaTitle, jsonLdScript } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { getCarBySlug, getPublicCarSlugs, getRelatedCars } from "@/services/car-detail";

/**
 * Vehicle detail (FR-DETAIL-001 to 009). Every read is cached, so known slugs prerender
 * at build time and others are upgraded to static pages after their first visit.
 *
 * `params` is awaited inside <Suspense>, as Partial Prefetching requires: awaiting it
 * above the boundary made every runtime regeneration fail (for example after a settings
 * save expired the cached pages), so all vehicle pages answered 500. The real 404 and
 * the 308 for an old slug are decided in Proxy before rendering (lib/car-route-guard.ts);
 * notFound() and permanentRedirect() here only cover a listing that changed in between.
 */

/** Placeholder so the route builds before any car exists; it resolves to a 404. */
const NO_CARS_YET = "no-cars-yet";

export async function generateStaticParams() {
  const settings = await getSiteSettings();
  const cars = await getPublicCarSlugs(publicStatuses(settings.inventory.showSoldListings));
  return cars.length > 0 ? cars.map((c) => ({ slug: c.slug })) : [{ slug: NO_CARS_YET }];
}

async function load(slug: string) {
  const settings = await getSiteSettings();
  const result = await getCarBySlug(slug, settings.inventory.showSoldListings);
  return { settings, result };
}

export async function generateMetadata({ params }: PageProps<"/cars/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (slug === NO_CARS_YET) return { title: "Vehicle not found" };
  const { settings, result } = await load(slug);
  if (result.kind !== "found") return { title: "Vehicle not found" };

  const { car } = result;
  const title = carMetaTitle(car);
  const description = carMetaDescription(car, settings);
  const canonical = carHref(car.slug);
  const image = car.images[0];
  return {
    title,
    description,
    alternates: { canonical },
    // Sold listings stay reachable when shown but are kept out of search results (FR-SEO-005).
    robots: car.status === "Sold" ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: settings.identity.dealershipName,
      ...(image && { images: [{ url: absoluteUrl(image.url), alt: image.alt }] }),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image && { images: [absoluteUrl(image.url)] }),
    },
  };
}

export default function CarDetailPage({ params }: PageProps<"/cars/[slug]">) {
  return (
    <Suspense fallback={<CarDetailSkeleton />}>
      <CarDetail params={params} />
    </Suspense>
  );
}

async function CarDetail({ params }: Pick<PageProps<"/cars/[slug]">, "params">) {
  const { slug } = await params;
  // The build-time placeholder never needs the database, so a build without one still succeeds.
  if (slug === NO_CARS_YET) notFound();
  const { settings, result } = await load(slug);

  if (result.kind === "redirect") permanentRedirect(carHref(result.slug));
  if (result.kind === "not-found") notFound();

  const { car } = result;
  const related = await getRelatedCars(car);
  const pageUrl = absoluteUrl(carHref(car.slug));

  return (
    <>
      <TrackEvent
        name="view_car"
        properties={{ carId: car.id, brand: car.brand, priceBand: priceBand(car.price) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(carJsonLd(car, settings, pageUrl)) }}
      />

      <CarDetailView car={car} settings={settings} related={related} pageUrl={pageUrl} />
    </>
  );
}
