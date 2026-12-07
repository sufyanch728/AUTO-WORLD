import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { getSiteSettings } from "@/lib/site-settings";

/**
 * Holding home page inside the Phase 2 shell. The real home page
 * (FR-HOME-001 to FR-HOME-008) replaces it in Phase 4.
 */
export default async function Home() {
  const { content, identity } = await getSiteSettings();
  const { hero } = content;

  return (
    <section className="relative flex flex-1 items-center overflow-hidden">
      <div aria-hidden className="bg-hero-glow pointer-events-none absolute inset-0" />
      <Container className="relative py-24 sm:py-32">
        <p className="text-electric-400 text-sm font-semibold tracking-[0.25em] uppercase">
          {identity.dealershipName}
        </p>
        <h1 className="mt-4 max-w-3xl text-5xl leading-tight font-bold text-balance sm:text-6xl">
          {hero.headline}
        </h1>
        <p className="text-text-muted mt-6 max-w-xl text-lg">{hero.text}</p>
        <div className="mt-10 flex flex-wrap gap-4">
          <ButtonLink href="/cars" size="lg">
            {hero.ctaLabel}
          </ButtonLink>
          <ButtonLink href="/contact" size="lg" variant="secondary">
            Contact us
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
