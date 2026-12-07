import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { INVENTORY_PATH } from "@/config/inventory";
import { whatsappHref } from "@/lib/contact";
import type { SiteSettings } from "@/validations/site-settings";

/** Closing call to action: browse the full inventory or get in touch (FR-HOME-005). */
export function CtaBand({ settings }: { settings: SiteSettings }) {
  const whatsapp = whatsappHref(
    settings.contact.whatsappNumber,
    `Hello ${settings.identity.dealershipName}, I'd like to know more about your cars.`,
  );

  return (
    <section aria-labelledby="cta-title" className="pb-20 sm:pb-28">
      <Container>
        <div className="border-electric-500/30 rounded-card relative isolate overflow-hidden border px-6 py-12 sm:px-12 sm:py-16">
          <div aria-hidden className="bg-hero-glow absolute inset-0 -z-10" />
          <div
            aria-hidden
            className="bg-electric-500/20 absolute -top-24 -right-24 -z-10 size-72 rounded-full blur-3xl"
          />
          <h2
            id="cta-title"
            className="max-w-2xl text-3xl font-bold tracking-tight text-balance sm:text-4xl"
          >
            Ready to find the one?
          </h2>
          <p className="text-text-muted mt-4 max-w-xl text-lg">
            Browse every car we have in stock, compare up to three side by side and book a test
            drive online.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <ButtonLink href={INVENTORY_PATH} size="lg">
              Browse full inventory
            </ButtonLink>
            {whatsapp ? (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses("secondary", "lg")}
              >
                Chat on WhatsApp
              </a>
            ) : (
              <ButtonLink href="/contact" size="lg" variant="secondary">
                Contact us
              </ButtonLink>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
