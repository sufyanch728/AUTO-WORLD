import { buttonClasses } from "@/components/ui/button";
import { mailtoHref, telHref, whatsappHref } from "@/lib/contact";
import type { PublicCarDetail } from "@/services/car-detail";
import type { SiteSettings } from "@/validations/site-settings";

/**
 * Contact actions on the detail page (FR-DETAIL-005, SRS 5.8). WhatsApp appears only when
 * a number is configured and opens with the car named. The enquiry and test-drive forms
 * are added in Phase 6; only Available cars will offer a test drive.
 */
export function ContactActions({
  car,
  settings,
  pageUrl,
}: {
  car: PublicCarDetail;
  settings: SiteSettings;
  pageUrl: string;
}) {
  const { contact } = settings;
  const whatsapp = whatsappHref(
    contact.whatsappNumber,
    `Hello, I'm interested in the ${car.title}: ${pageUrl}`,
  );
  const phone = telHref(contact.phone);
  const email = mailtoHref(contact.email);
  const emailHref = email
    ? `${email}?subject=${encodeURIComponent(`Enquiry: ${car.title}`)}&body=${encodeURIComponent(`${pageUrl}\n\n`)}`
    : null;

  if (!whatsapp && !phone && !emailHref) return null;

  return (
    <div className="flex flex-col gap-3">
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses("primary", "lg", "w-full")}
        >
          Chat on WhatsApp
        </a>
      )}
      <div className="grid grid-cols-2 gap-3">
        {phone && (
          <a
            href={phone}
            className={buttonClasses(whatsapp ? "secondary" : "primary", "md", "w-full")}
          >
            Call us
          </a>
        )}
        {emailHref && (
          <a
            href={emailHref}
            className={buttonClasses("secondary", "md", phone ? "w-full" : "col-span-2 w-full")}
          >
            Email us
          </a>
        )}
      </div>
    </div>
  );
}
