import type { Metadata } from "next";
import { BrowseBy } from "@/components/home/browse-by";
import { CtaBand } from "@/components/home/cta-band";
import { FeaturedCars } from "@/components/home/featured-cars";
import { Hero } from "@/components/home/hero";
import { Highlights } from "@/components/home/highlights";
import { Testimonials } from "@/components/home/testimonials";
import { getSiteSettings } from "@/lib/site-settings";
import { getFeaturedCars, getInventoryFacets } from "@/services/cars";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/**
 * Home page (FR-HOME-001 to 008). Every listing shown comes from the public car service,
 * which returns only public-eligible listings (FR-HOME-008). Optional sections hide
 * themselves when their content is empty.
 */
export default async function Home() {
  const settings = await getSiteSettings();
  const [featured, facets] = await Promise.all([
    getFeaturedCars(settings.inventory.featuredLimit),
    getInventoryFacets(settings.inventory.showSoldListings),
  ]);

  return (
    <>
      <Hero settings={settings} inStock={facets.total} />
      <Highlights items={settings.content.highlights} />
      <FeaturedCars cars={featured} regional={settings.regional} />
      <BrowseBy facets={facets} />
      <Testimonials items={settings.content.testimonials} />
      <CtaBand settings={settings} />
    </>
  );
}
