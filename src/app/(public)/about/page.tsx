import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getSiteSettings } from "@/lib/site-settings";

export const metadata: Metadata = { title: "About us", alternates: { canonical: "/about" } };

/** About page; content comes from site settings (FR-UI-007). */
export default async function AboutPage() {
  const { identity } = await getSiteSettings();
  const paragraphs = identity.aboutContent
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <>
      <PageHeader
        title={`About ${identity.dealershipName}`}
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "About" }]}
      />
      <Container className="py-12 sm:py-16">
        {paragraphs.length > 0 ? (
          <div className="text-text-muted max-w-3xl space-y-5 text-lg leading-relaxed">
            {paragraphs.map((p, i) => (
              <p key={i} className="whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Our story is coming soon"
            description="In the meantime, take a look at the cars we have in stock."
            action={<ButtonLink href="/cars">Browse inventory</ButtonLink>}
          />
        )}
      </Container>
    </>
  );
}
