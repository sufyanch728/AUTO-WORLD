import { Container } from "@/components/ui/container";
import type { SiteSettings } from "@/validations/site-settings";

/** Dealership highlights from settings (FR-HOME-007). Hidden when none are entered. */
export function Highlights({ items }: { items: SiteSettings["content"]["highlights"] }) {
  if (items.length === 0) return null;

  return (
    <section aria-label="Why buy from us" className="relative z-10 -mt-10 sm:-mt-14">
      <Container>
        <ul className="glass rounded-card divide-navy-700/60 grid divide-y sm:grid-cols-2 sm:divide-y-0 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
          {items.map((item, i) => (
            <li
              key={`${item.title}-${i}`}
              className="lg:border-navy-700/60 flex gap-4 p-6 lg:not-first:border-l"
            >
              <span
                aria-hidden
                className="bg-electric-500/12 text-electric-300 grid size-10 shrink-0 place-items-center rounded-xl font-mono text-sm font-semibold"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="font-semibold">{item.title}</h3>
                {item.text && <p className="text-text-muted mt-1 text-sm">{item.text}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
