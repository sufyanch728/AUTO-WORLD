import { AppImage } from "@/components/ui/app-image";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { INVENTORY_PATH } from "@/config/inventory";
import { formatNumber } from "@/lib/format";
import type { SiteSettings } from "@/validations/site-settings";
import { HeroVideo } from "./hero-video";

/** Shown until the dealership uploads its own hero image in settings. */
export const DEFAULT_HERO_IMAGE = "/images/hero-default.svg";

/**
 * Home hero (FR-HOME-001 to 003, 005): headline, supporting text and call to action from
 * settings, over a high-quality image with an optional background video.
 */
export function Hero({ settings, inStock }: { settings: SiteSettings; inStock: number }) {
  const { hero } = settings.content;
  const image = hero.image;

  return (
    // Dark in both themes: the headline sits on a photo or video behind a dark overlay.
    <section
      aria-labelledby="hero-title"
      data-theme="dark"
      className="bg-ink-950 text-text relative isolate overflow-hidden"
    >
      <div className="absolute inset-0 -z-10">
        <AppImage
          src={image?.url ?? DEFAULT_HERO_IMAGE}
          alt={image?.alt ?? ""}
          fill
          preload
          sizes="100vw"
          className="object-cover object-[70%_center]"
        />
        {hero.videoUrl && <HeroVideo key={hero.videoUrl} src={hero.videoUrl} />}
        {/* Keeps the headline readable over any image (NFR-UX-004). */}
        <div className="from-ink-950 via-ink-950/80 absolute inset-0 bg-linear-to-r to-transparent" />
        <div className="from-ink-950 absolute inset-x-0 bottom-0 h-40 bg-linear-to-t to-transparent" />
      </div>

      <Container className="flex min-h-[min(78vh,760px)] flex-col justify-center py-24 sm:py-32">
        <p className="text-electric-400 text-sm font-semibold tracking-[0.25em] uppercase">
          {settings.identity.dealershipName}
        </p>
        <h1
          id="hero-title"
          className="mt-4 max-w-3xl text-5xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl lg:text-7xl"
        >
          {hero.headline}
        </h1>
        {hero.text && (
          <p className="text-text-muted mt-6 max-w-xl text-lg sm:text-xl">{hero.text}</p>
        )}
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <ButtonLink href={INVENTORY_PATH} size="lg">
            {hero.ctaLabel}
          </ButtonLink>
          <ButtonLink href="/contact" size="lg" variant="secondary">
            Contact us
          </ButtonLink>
        </div>
        {inStock > 0 && (
          <p className="text-text-muted mt-10 flex items-center gap-2 text-sm">
            <span
              aria-hidden
              className="bg-success shadow-success size-2 rounded-full shadow-[0_0_12px]"
            />
            <span>
              <strong className="text-text font-semibold tabular-nums">
                {formatNumber(inStock, settings.regional.locale)}
              </strong>{" "}
              {inStock === 1 ? "vehicle" : "vehicles"} in stock
            </span>
          </p>
        )}
      </Container>
    </section>
  );
}
