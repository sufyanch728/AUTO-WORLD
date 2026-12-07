import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { TrackEvent } from "@/components/analytics/track";
import { CarCard } from "@/components/cars/car-card";
import { ContactActions } from "@/components/cars/contact-actions";
import { Gallery } from "@/components/cars/gallery";
import { CompareToggle, FavouriteToggle } from "@/components/cars/list-toggles";
import { SpecList } from "@/components/cars/spec-list";
import { StatusBadge } from "@/components/cars/status-badge";
import { EnquiryForm } from "@/components/forms/enquiry-form";
import { TestDriveForm } from "@/components/forms/test-drive-form";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { publicStatuses } from "@/config/constants";
import { carHref, INVENTORY_PATH } from "@/config/inventory";
import { priceBand } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { absoluteUrl, carJsonLd, carMetaDescription, carMetaTitle, jsonLdScript } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { getCarBySlug, getPublicCarSlugs, getRelatedCars } from "@/services/car-detail";

/**
 * Vehicle detail (FR-DETAIL-001 to 009). Every read is cached, so the page prerenders:
 * known slugs at build time, new ones on their first request. notFound() and the 308
 * redirect for an old slug therefore run before the response starts and keep their
 * real HTTP status (FR-DETAIL-007, 008).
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

export default async function CarDetailPage({ params }: PageProps<"/cars/[slug]">) {
  const { slug } = await params;
  const { settings, result } = await load(slug);

  if (result.kind === "redirect") permanentRedirect(carHref(result.slug));
  if (result.kind === "not-found") notFound();

  const { car } = result;
  const related = await getRelatedCars(car);
  const pageUrl = absoluteUrl(carHref(car.slug));
  const unavailableForTestDrive = car.status !== "Available";
  const carRef = { id: car.id, slug: car.slug, title: car.title };
  const leadProps = {
    requireConsent: settings.leads.requireConsent,
    dealershipName: settings.identity.dealershipName,
  };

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

      <Container className="py-8 sm:py-10">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Cars", href: INVENTORY_PATH },
            { label: car.title },
          ]}
        />

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] xl:gap-12">
          <div className="min-w-0 space-y-10">
            <Gallery images={car.images} title={car.title} />

            {car.description && (
              <section aria-labelledby="about-car">
                <h2 id="about-car" className="text-xl font-semibold">
                  About this car
                </h2>
                {/* Plain text, shown exactly as entered; HTML is never rendered (SRS 8.3.1). */}
                <p className="text-text-muted mt-3 leading-relaxed whitespace-pre-line">
                  {car.description}
                </p>
              </section>
            )}

            <section aria-labelledby="specs">
              <h2 id="specs" className="text-xl font-semibold">
                Specifications
              </h2>
              <div className="mt-4">
                <SpecList car={car} regional={settings.regional} />
              </div>
            </section>

            {car.features.length > 0 && (
              <section aria-labelledby="features">
                <h2 id="features" className="text-xl font-semibold">
                  Features
                </h2>
                <ul className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {car.features.map((f) => (
                    <li key={f} className="text-text-muted flex items-start gap-2.5">
                      <span aria-hidden className="text-electric-400 mt-0.5">
                        ✓
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="border-line bg-ink-900 rounded-card space-y-6 border p-6">
              <div>
                <StatusBadge status={car.status} />
                <h1 className="mt-3 text-2xl leading-tight font-bold text-balance sm:text-3xl">
                  {car.title}
                </h1>
                <p className="text-text-subtle mt-1 text-sm">
                  {[car.year, car.condition, car.bodyType].filter(Boolean).join(" · ")}
                </p>
              </div>

              <p className="text-3xl font-bold tabular-nums">
                {car.price !== undefined ? (
                  formatPrice(car.price, settings.regional)
                ) : (
                  <span className="text-text-muted text-xl">Price on request</span>
                )}
              </p>

              {unavailableForTestDrive && (
                // FR-DETAIL-009: make the status and its effect obvious.
                <div
                  role="status"
                  className={
                    car.status === "Sold"
                      ? "border-danger/40 bg-danger/10 rounded-xl border p-4 text-sm"
                      : "border-warning/40 bg-warning/10 rounded-xl border p-4 text-sm"
                  }
                >
                  <p className="font-semibold">
                    {car.status === "Sold" ? "This car has been sold." : "This car is reserved."}
                  </p>
                  <p className="text-text-muted mt-1">
                    Test drives are not available for this car. You can still contact us about it
                    {car.status === "Sold" ? " or ask about similar vehicles" : ""}.
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-3">
                <a href="#enquire" className={buttonClasses("primary", "lg", "w-full")}>
                  Send an enquiry
                </a>
                {!unavailableForTestDrive && (
                  <a href="#test-drive" className={buttonClasses("secondary", "lg", "w-full")}>
                    Request a test drive
                  </a>
                )}
              </div>

              <ContactActions car={car} settings={settings} pageUrl={pageUrl} />

              <div className="border-line grid grid-cols-2 gap-3 border-t pt-6">
                <FavouriteToggle car={carRef} />
                <CompareToggle car={carRef} />
              </div>
            </div>
          </aside>
        </div>

        {/* FR-ENQ-001, FR-TD-001: enquiry for every public car; test drive only when Available. */}
        <div className="mt-14 grid scroll-mt-24 gap-8 lg:grid-cols-2">
          <section
            id="enquire"
            aria-labelledby="enquire-title"
            className="border-line bg-ink-900 rounded-card scroll-mt-24 border p-6 sm:p-8"
          >
            <h2 id="enquire-title" className="text-xl font-semibold">
              Ask about this car
            </h2>
            <p className="text-text-muted mt-1 mb-6 text-sm">
              Questions about price, history or finance? Send us a message.
            </p>
            <EnquiryForm car={{ id: car.id, title: car.title }} {...leadProps} />
          </section>

          <section
            id="test-drive"
            aria-labelledby="test-drive-title"
            className="border-line bg-ink-900 rounded-card scroll-mt-24 border p-6 sm:p-8"
          >
            <h2 id="test-drive-title" className="text-xl font-semibold">
              Request a test drive
            </h2>
            {unavailableForTestDrive ? (
              <p className="text-text-muted mt-3 text-sm">
                Test drives are not available because this car is {car.status.toLowerCase()}. You
                can still send us an enquiry
                {car.status === "Sold" ? " or ask about similar vehicles" : ""}.
              </p>
            ) : (
              <>
                <p className="text-text-muted mt-1 mb-6 text-sm">
                  Pick a time that suits you and we&apos;ll be in touch to confirm.
                </p>
                <TestDriveForm
                  car={{ id: car.id, title: car.title }}
                  locale={settings.regional.locale}
                  {...leadProps}
                />
              </>
            )}
          </section>
        </div>
      </Container>

      {related.length > 0 && (
        <section aria-labelledby="related-title" className="border-line border-t py-14 sm:py-20">
          <Container>
            <SectionHeading id="related-title" eyebrow="You may also like" title="Similar cars" />
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
              {related.map((r) => (
                <li key={r.id} className="grid">
                  <CarCard car={r} regional={settings.regional} />
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}
    </>
  );
}
