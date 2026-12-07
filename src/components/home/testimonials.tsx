import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import type { SiteSettings } from "@/validations/site-settings";

/**
 * Approved testimonials entered in settings (FR-HOME-007). Customers cannot submit
 * reviews in the first release (SRS 4.2). Hidden when none are entered.
 */
export function Testimonials({ items }: { items: SiteSettings["content"]["testimonials"] }) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="testimonials-title" className="py-16 sm:py-24">
      <Container>
        <SectionHeading
          id="testimonials-title"
          eyebrow="Customers"
          title="What our customers say"
        />
        <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((t, i) => (
            <li key={`${t.author}-${i}`}>
              <figure className="border-line bg-ink-900 rounded-card flex h-full flex-col border p-6">
                <span aria-hidden className="text-electric-500 font-serif text-5xl leading-none">
                  &ldquo;
                </span>
                <blockquote className="text-text mt-2 flex-1 text-lg leading-relaxed">
                  {t.quote}
                </blockquote>
                <figcaption className="text-text-muted mt-6 text-sm font-medium">
                  {t.author}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
