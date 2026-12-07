import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Privacy notice",
  alternates: { canonical: "/privacy" },
};

/**
 * Privacy notice (FR-UI-007). The dealership supplies the final text before launch
 * (SRS 17.2); this placeholder must be replaced before production.
 */
export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        title="Privacy notice"
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Privacy notice" }]}
      />
      <Container className="py-12 sm:py-16">
        <div className="text-text-muted max-w-3xl space-y-5 text-lg leading-relaxed">
          <p>
            Our full privacy notice is being prepared and will be published here before this site
            goes live.
          </p>
          <p>
            In short: we only use the details you send through our enquiry and test-drive forms to
            respond to your request. Your Compare and Favourites lists are stored in your own
            browser, not on our servers.
          </p>
        </div>
      </Container>
    </>
  );
}
