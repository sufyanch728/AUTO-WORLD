import Link from "next/link";
import { StatusBadge } from "@/components/cars/status-badge";
import { carHref } from "@/config/inventory";
import { mailtoHref, telHref, whatsappHref } from "@/lib/contact";
import { formatPrice } from "@/lib/format";
import type { LinkedCar } from "@/services/admin-leads";

/** Customer contact details and the linked vehicle (FR-CRM-004). */

export function ContactCard({
  name,
  phone,
  email,
  subject,
}: {
  name: string;
  phone?: string;
  email?: string;
  subject: string;
}) {
  const tel = phone ? telHref(phone) : null;
  const wa = phone ? whatsappHref(phone, `Hello ${name}, `) : null;
  const mail = email ? mailtoHref(email) : null;
  const link = "text-electric-400 hover:underline";
  return (
    <section
      aria-labelledby="contact-title"
      className="border-line bg-ink-900 rounded-card border p-5 sm:p-6"
    >
      <h2 id="contact-title" className="font-semibold">
        Contact
      </h2>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
        <dt className="text-text-subtle">Name</dt>
        <dd>{name}</dd>
        <dt className="text-text-subtle">Phone</dt>
        <dd>
          {phone ? (
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {tel ? (
                <a href={tel} className={link}>
                  {phone}
                </a>
              ) : (
                phone
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className={link}>
                  WhatsApp ↗
                </a>
              )}
            </span>
          ) : (
            <span className="text-text-subtle">Not given</span>
          )}
        </dd>
        <dt className="text-text-subtle">Email</dt>
        <dd className="break-all">
          {email ? (
            mail ? (
              <a href={`${mail}?subject=${encodeURIComponent(subject)}`} className={link}>
                {email}
              </a>
            ) : (
              email
            )
          ) : (
            <span className="text-text-subtle">Not given</span>
          )}
        </dd>
      </dl>
    </section>
  );
}

export function LinkedCarCard({
  car,
  regional,
}: {
  car: NonNullable<LinkedCar>;
  regional: { currency: string; locale: string };
}) {
  const isPublic =
    car.kind === "live" &&
    (car.status === "Available" || car.status === "Reserved" || car.status === "Sold");
  return (
    <section
      aria-labelledby="car-title"
      className="border-line bg-ink-900 rounded-card border p-5 sm:p-6"
    >
      <h2 id="car-title" className="font-semibold">
        Vehicle
      </h2>
      {car.kind === "live" ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <Link href={`/admin/cars/${car.id}`} className="font-medium hover:underline">
            {car.title}
          </Link>
          <StatusBadge status={car.status} />
          {isPublic && (
            <Link
              href={carHref(car.slug)}
              target="_blank"
              className="text-electric-400 hover:underline"
            >
              View on website ↗
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-3 text-sm">
          <p className="font-medium">{car.title}</p>
          <p className="text-text-subtle mt-1">
            The listing has been deleted. These are its details when the request was made
            {car.price !== undefined ? `: ${formatPrice(car.price, regional)}` : ""}.
          </p>
        </div>
      )}
    </section>
  );
}
