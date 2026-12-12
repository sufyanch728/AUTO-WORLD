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
import { Skeleton } from "@/components/ui/skeleton";
import { INVENTORY_PATH } from "@/config/inventory";
import { formatPrice } from "@/lib/format";
import type { SiteSettings } from "@/lib/site-settings";
import type { PublicCarSummary } from "@/services/cars";
import type { PublicCarDetail } from "@/services/car-detail";

/**
 * The vehicle detail layout (FR-DETAIL-001 to 009). The public page and the admin preview
 * (FR-ADM-011) both render it, so a preview shows the listing exactly as it will appear.
 * In a preview the contact actions, list toggles and forms are inert.
 */
export function CarDetailView({
  car,
  settings,
  related,
  pageUrl,
  preview = false,
}: {
  car: PublicCarDetail;
  settings: SiteSettings;
  related: PublicCarSummary[];
  pageUrl: string;
  preview?: boolean;
}) {
  const unavailableForTestDrive = car.status !== "Available";
  const carRef = { id: car.id, slug: car.slug, title: car.title };
  const leadProps = {
    requireConsent: settings.leads.requireConsent,
    dealershipName: settings.identity.dealershipName,
  };

  return (
    <>
      <Container className="py-8 sm:py-10">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Cars", href: INVENTORY_PATH },
            { label: car.title },
          ]}
        />

        {/* On phones the summary (title, price, actions) follows the photos straight away;
            from lg it is a sticky column beside the gallery and the details. */}
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-y-10 xl:gap-x-12">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <Gallery images={car.images} title={car.title} />
          </div>

          <aside className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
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

              <div inert={preview} className="space-y-6">
                <ContactActions car={car} settings={settings} pageUrl={pageUrl} />

                <div className="border-line grid grid-cols-2 gap-3 border-t pt-6">
                  <FavouriteToggle car={carRef} />
                  <CompareToggle car={carRef} />
                </div>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-start-2">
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
        </div>

        {/* FR-ENQ-001, FR-TD-001: enquiry for every public car; test drive only when Available. */}
        <div inert={preview} className="mt-14 grid scroll-mt-24 gap-8 lg:grid-cols-2">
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

/**
 * Placeholder with the detail layout's proportions, shown only while a listing that was
 * not prerendered streams in (no layout shift when it arrives).
 */
export function CarDetailSkeleton() {
  return (
    <Container className="py-8 sm:py-10" aria-busy="true">
      <span className="sr-only">Loading vehicle details…</span>
      <Skeleton className="h-4 w-56" />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] xl:gap-12">
        <div className="min-w-0 space-y-6">
          <Skeleton className="rounded-card aspect-4/3 w-full" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-9 w-4/5" />
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-11 w-full rounded-full" />
          <Skeleton className="h-11 w-full rounded-full" />
        </div>
      </div>
    </Container>
  );
}
