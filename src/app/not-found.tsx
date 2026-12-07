import type { Metadata } from "next";
import { PublicShell } from "@/components/layout/public-shell";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = { title: "Page not found" };

/**
 * Branded Not-found page with a link back to the inventory (FR-UI-008, SRS 13.1).
 * Handles unmatched URLs and notFound() calls; it renders outside the (public)
 * layout, so it brings its own header and footer.
 */
export default function NotFound() {
  return (
    <PublicShell>
      <section className="relative flex flex-1 items-center overflow-hidden">
        <div aria-hidden className="bg-hero-glow pointer-events-none absolute inset-0" />
        <Container className="relative py-24 text-center sm:py-32">
          <p className="text-electric-400 font-mono text-sm font-semibold tracking-[0.3em]">404</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            This road doesn&rsquo;t go anywhere
          </h1>
          <p className="text-text-muted mx-auto mt-5 max-w-lg text-lg">
            The page or vehicle you&rsquo;re looking for may have been sold, moved or never existed.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <ButtonLink href="/cars" size="lg">
              Browse inventory
            </ButtonLink>
            <ButtonLink href="/" size="lg" variant="secondary">
              Back to home
            </ButtonLink>
          </div>
        </Container>
      </section>
    </PublicShell>
  );
}
