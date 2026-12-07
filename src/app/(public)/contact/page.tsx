import type { Metadata } from "next";
import { TrackedAnchor } from "@/components/analytics/track";
import { EnquiryForm } from "@/components/forms/enquiry-form";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { isAllowedMapEmbed } from "@/config/security";
import { mailtoHref, telHref, whatsappHref } from "@/lib/contact";
import { getSiteSettings } from "@/lib/site-settings";

export const metadata: Metadata = { title: "Contact", alternates: { canonical: "/contact" } };

/**
 * Contact details from site settings (SRS 5.8, FR-CON-002); empty fields are hidden.
 * The general enquiry form is always available (FR-ENQ-001).
 */
export default async function ContactPage() {
  const { identity, contact, leads } = await getSiteSettings();
  const phone = telHref(contact.phone);
  const whatsapp = whatsappHref(
    contact.whatsappNumber,
    `Hello ${identity.dealershipName}, I have a question.`,
  );
  const email = mailtoHref(contact.email);
  const address = contact.address.trim();
  // Only embeds the Content-Security-Policy allows are framed (SRS 11.2).
  const map = isAllowedMapEmbed(contact.mapEmbedUrl) ? contact.mapEmbedUrl : null;
  const hasAny = phone || whatsapp || email || address;

  return (
    <>
      <PageHeader
        title="Get in touch"
        description="Questions about a vehicle, financing or a test drive? We're happy to help."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Contact" }]}
      />
      <Container className="py-12 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-start">
          <div className="space-y-8">
            {hasAny ? (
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
                    <TrackedAnchor
                      event="click_whatsapp"
                      pageType="contact"
                      href={whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClasses("primary")}
                    >
                      Chat on WhatsApp
                    </TrackedAnchor>
                  )}
                  {phone && (
                    <TrackedAnchor
                      event="click_phone"
                      pageType="contact"
                      href={phone}
                      className={buttonClasses(whatsapp ? "secondary" : "primary")}
                    >
                      Call now
                    </TrackedAnchor>
                  )}
                </div>
              </div>
            ) : (
              <div className="glass rounded-card p-6 sm:p-8">
                <h2 className="text-lg font-semibold">Send us a message</h2>
                <p className="text-text-muted mt-2">
                  Our phone and address details will be published soon. In the meantime, use the
                  form and we&apos;ll reply as quickly as we can.
                </p>
              </div>
            )}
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

          <section
            aria-labelledby="general-enquiry"
            className="border-line bg-ink-900 rounded-card border p-6 sm:p-8"
          >
            <h2 id="general-enquiry" className="text-xl font-semibold">
              Send an enquiry
            </h2>
            <p className="text-text-muted mt-1 mb-6 text-sm">
              Ask us anything – stock, finance, part exchange or opening times.
            </p>
            <EnquiryForm
              requireConsent={leads.requireConsent}
              dealershipName={identity.dealershipName}
            />
          </section>
        </div>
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
