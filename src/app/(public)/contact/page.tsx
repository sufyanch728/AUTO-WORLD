import type { Metadata } from "next";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { mailtoHref, safeExternalUrl, telHref, whatsappHref } from "@/lib/contact";
import { getSiteSettings } from "@/lib/site-settings";

export const metadata: Metadata = { title: "Contact", alternates: { canonical: "/contact" } };

/**
 * Contact details from site settings (SRS 5.8); empty fields are hidden.
 * The general enquiry form is added in Phase 6.
 */
export default async function ContactPage() {
  const { identity, contact } = await getSiteSettings();
  const phone = telHref(contact.phone);
  const whatsapp = whatsappHref(
    contact.whatsappNumber,
    `Hello ${identity.dealershipName}, I have a question.`,
  );
  const email = mailtoHref(contact.email);
  const address = contact.address.trim();
  const map = safeExternalUrl(contact.mapEmbedUrl);
  const hasAny = phone || whatsapp || email || address;

  return (
    <>
      <PageHeader
        title="Get in touch"
        description="Questions about a vehicle, financing or a test drive? We're happy to help."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Contact" }]}
      />
      <Container className="py-12 sm:py-16">
        {hasAny ? (
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="glass rounded-card space-y-6 p-6 sm:p-8">
              {phone && (
                <ContactRow label="Phone">
                  <a href={phone} className="hover:text-electric-300 tabular-nums">
                    {contact.phone}
                  </a>
                </ContactRow>
              )}
              {email && (
                <ContactRow label="Email">
                  <a href={email} className="hover:text-electric-300 break-all">
                    {contact.email}
                  </a>
                </ContactRow>
              )}
              {address && (
                <ContactRow label="Address">
                  <span className="whitespace-pre-line">{address}</span>
                </ContactRow>
              )}
              <div className="flex flex-wrap gap-3 pt-2">
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses("primary")}
                  >
                    Chat on WhatsApp
                  </a>
                )}
                {phone && (
                  <a href={phone} className={buttonClasses(whatsapp ? "secondary" : "primary")}>
                    Call now
                  </a>
                )}
              </div>
            </div>
            {map && (
              <iframe
                src={map}
                title={`Map showing ${identity.dealershipName}`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="border-line rounded-card aspect-4/3 w-full border"
              />
            )}
          </div>
        ) : (
          <EmptyState
            title="Contact details coming soon"
            description="Our contact information hasn't been published yet. Please check back shortly."
            action={<ButtonLink href="/cars">Browse inventory</ButtonLink>}
          />
        )}
      </Container>
    </>
  );
}

function ContactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-text-subtle text-xs font-semibold tracking-[0.2em] uppercase">{label}</p>
      <div className="text-text mt-1.5 text-lg">{children}</div>
    </div>
  );
}
