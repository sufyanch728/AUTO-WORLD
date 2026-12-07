import { TrackedAnchor } from "@/components/analytics/track";
import { buttonClasses } from "@/components/ui/button";
import { mailtoHref, telHref, whatsappHref } from "@/lib/contact";
import type { PublicCarDetail } from "@/services/car-detail";
import type { SiteSettings } from "@/validations/site-settings";

/**
 * Direct contact on the detail page (FR-DETAIL-005, FR-CON-001). WhatsApp appears only
 * when a number is configured and opens with the car named and linked.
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
        <TrackedAnchor
          event="click_whatsapp"
          pageType="car_detail"
          carId={car.id}
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses("secondary", "md", "w-full")}
        >
          Chat on WhatsApp
        </TrackedAnchor>
      )}
      <div className="grid grid-cols-2 gap-3">
        {phone && (
          <TrackedAnchor
            event="click_phone"
            pageType="car_detail"
            carId={car.id}
            href={phone}
            className={buttonClasses("secondary", "md", emailHref ? "w-full" : "col-span-2 w-full")}
          >
            Call us
          </TrackedAnchor>
        )}
        {emailHref && (
          <a
            href={emailHref}
            className={buttonClasses("ghost", "md", phone ? "w-full" : "col-span-2 w-full")}
          >
            Email us
          </a>
        )}
      </div>
    </div>
  );
}
