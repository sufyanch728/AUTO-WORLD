import { SITE_DEFAULTS } from "@/config/site-defaults";

/**
 * Phase 1 holding page. It shows the design tokens in use and is replaced by
 * the real home page in Phase 4 (FR-HOME-001 to FR-HOME-008).
 */
export default function Home() {
  const { hero, identity } = SITE_DEFAULTS;

  return (
    <main className="relative flex flex-1 items-center overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(59_156_255/0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgb(20_37_74/0.9),transparent_60%)]"
      />
      <section className="relative mx-auto w-full max-w-6xl px-6 py-24">
        <p className="text-electric-400 text-sm font-semibold tracking-[0.25em] uppercase">
          {identity.dealershipName}
        </p>
        <h1 className="mt-4 max-w-3xl text-5xl leading-tight font-bold text-balance sm:text-6xl">
          {hero.headline}
        </h1>
        <p className="text-text-muted mt-6 max-w-xl text-lg">{hero.text}</p>
        <div className="mt-10 flex flex-wrap gap-4">
          <span className="bg-electric-500 text-ink-950 shadow-glow inline-flex items-center rounded-full px-6 py-3 font-semibold">
            {hero.ctaLabel}
          </span>
          <span className="border-navy-700 bg-navy-850/70 text-text-muted inline-flex items-center rounded-full border px-6 py-3 backdrop-blur">
            Inventory arrives in Phase 5
          </span>
        </div>
        <p className="text-text-subtle mt-16 text-sm">
          Project foundation (SRS v1.1, Phase 1). Next.js, TypeScript strict, Tailwind design
          tokens, ESLint, Prettier and Vitest are configured.
        </p>
      </section>
    </main>
  );
}
