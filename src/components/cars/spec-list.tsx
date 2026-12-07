import { formatMileage, formatNumber } from "@/lib/format";
import type { PublicCarDetail } from "@/services/car-detail";
import type { SiteSettings } from "@/validations/site-settings";

/** Every populated specification (FR-DETAIL-002); empty ones are left out. */
export function carSpecs(
  car: PublicCarDetail,
  regional: SiteSettings["regional"],
): Array<{ label: string; value: string }> {
  const { locale, mileageUnit } = regional;
  const rows: Array<[string, string | number | undefined]> = [
    ["Year", car.year],
    ["Condition", car.condition],
    [
      "Mileage",
      car.mileage !== undefined ? formatMileage(car.mileage, mileageUnit, locale) : undefined,
    ],
    ["Fuel type", car.fuelType],
    ["Transmission", car.transmission],
    ["Body type", car.bodyType],
    [
      "Engine capacity",
      // Not applicable to electric vehicles (SRS 8.3.1).
      car.fuelType === "Electric"
        ? "Not applicable"
        : car.engineCapacityCc !== undefined
          ? `${formatNumber(car.engineCapacityCc, locale)} cc`
          : undefined,
    ],
    ["Engine", car.engine],
    ["Drivetrain", car.drivetrain],
    ["Exterior colour", car.exteriorColour],
    ["Seats", car.seats],
    ["Make", car.brand],
    ["Model", car.model],
  ];
  return rows
    .filter((r): r is [string, string | number] => r[1] !== undefined && r[1] !== "")
    .map(([label, value]) => ({ label, value: String(value) }));
}

export function SpecList({
  car,
  regional,
}: {
  car: PublicCarDetail;
  regional: SiteSettings["regional"];
}) {
  const specs = carSpecs(car, regional);
  if (specs.length === 0) return null;
  return (
    <dl className="border-line divide-line grid divide-y overflow-hidden rounded-xl border sm:grid-cols-2 sm:divide-y-0">
      {specs.map((s, i) => (
        <div
          key={s.label}
          className={`sm:border-line flex items-baseline justify-between gap-4 px-4 py-3 ${i >= 2 ? "sm:border-t" : ""} ${i % 2 === 1 ? "sm:border-l" : ""}`}
        >
          <dt className="text-text-subtle text-sm">{s.label}</dt>
          <dd className="text-right font-medium">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}
