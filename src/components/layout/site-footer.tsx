import Link from "next/link";
import { PUBLIC_NAV } from "@/config/navigation";
import { SOCIAL_LABELS, SOCIAL_NETWORKS } from "@/config/site-defaults";
import type { SiteSettings } from "@/validations/site-settings";
import { Container } from "@/components/ui/container";
import { mailtoHref, safeExternalUrl, telHref, whatsappHref } from "@/lib/contact";
import { Brand } from "./brand";

/** Public footer: contact details, navigation, privacy and social links (FR-UI-003). */
export function SiteFooter({ settings }: { settings: SiteSettings }) {
  const { identity, contact } = settings;

  const contactItems = [
    { label: "Phone", value: contact.phone, href: telHref(contact.phone) },
    {
      label: "WhatsApp",
      value: contact.whatsappNumber,
      href: whatsappHref(contact.whatsappNumber),
    },
    { label: "Email", value: contact.email, href: mailtoHref(contact.email) },
    { label: "Address", value: contact.address, href: null },
  ].filter((item) => item.value.trim() !== "");

  const socials = SOCIAL_NETWORKS.flatMap((network) => {
    const href = safeExternalUrl(contact.socialLinks[network]);
    return href ? [{ network, href }] : [];
  });

  return (
    <footer className="border-line bg-ink-900/60 mt-auto border-t">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <Brand name={identity.dealershipName} logo={identity.logo} />
          <p className="text-text-muted mt-4 max-w-sm text-sm">
            Browse our inventory, compare vehicles side by side and book a test drive online.
          </p>
          {socials.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Social media">
              {socials.map(({ network, href }) => (
                <li key={network}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border-navy-700 text-text-muted hover:border-electric-500/60 hover:text-text inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors"
                  >
                    {SOCIAL_LABELS[network]}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h2 className="text-text-subtle text-xs font-semibold tracking-[0.2em] uppercase">
            Explore
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            {PUBLIC_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-text-muted hover:text-text transition-colors"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-text-subtle text-xs font-semibold tracking-[0.2em] uppercase">
            Contact
          </h2>
          {contactItems.length > 0 ? (
            <dl className="mt-4 space-y-3 text-sm">
              {contactItems.map((item) => (
                <div key={item.label}>
                  <dt className="text-text-subtle">{item.label}</dt>
                  <dd className="text-text-muted mt-0.5 whitespace-pre-line">
                    {item.href ? (
                      <a
                        href={item.href}
                        className="hover:text-text transition-colors"
                        {...(item.href.startsWith("http") && {
                          target: "_blank",
                          rel: "noopener noreferrer",
                        })}
                      >
                        {item.value}
                      </a>
                    ) : (
                      item.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-text-muted mt-4 text-sm">
              <Link href="/contact" className="hover:text-text transition-colors">
                Get in touch
              </Link>
            </p>
          )}
        </div>
      </Container>

      <div className="border-line border-t">
        <Container className="text-text-subtle flex flex-col gap-3 py-6 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {BUILD_YEAR} {identity.dealershipName}. All rights reserved.
          </p>
          <Link href="/privacy" className="hover:text-text transition-colors">
            Privacy notice
          </Link>
        </Container>
      </div>
    </footer>
  );
}

// Evaluated once per build/server start; reading the clock during a prerender is not allowed.
const BUILD_YEAR = new Date().getFullYear();
