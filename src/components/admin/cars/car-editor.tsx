"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FormAlert, SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { Button, buttonClasses } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { BODY_TYPES, CONDITIONS, DRIVETRAINS, FUEL_TYPES, TRANSMISSIONS } from "@/config/constants";
import type { AdminCar } from "@/services/admin-cars";
import type { PublicationIssue } from "@/validations/car";
import { adminFetch } from "../api-client";
import { useConfirm } from "../confirm-dialog";
import { ImageManager, type EditorImage } from "./image-manager";
import { CarSidePanel } from "./car-side-panel";

/**
 * Create and edit a listing (FR-ADM-003, 004, 006, 008, 014). The form sends every field;
 * an empty field is cleared. Saving an edit sends the updatedAt value this page loaded,
 * so a change made meanwhile by someone else is reported instead of overwritten.
 */

export type Regional = {
  currency: string;
  mileageUnit: "km" | "mi";
  locale: string;
  timezone: string;
};

const CARS_API = "/api/admin/cars";

function readPayload(form: HTMLFormElement, images: EditorImage[]) {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = String(data.get(name) ?? "").trim();
    return value === "" ? null : value;
  };
  // Invalid numbers are sent as typed so the server explains what is wrong.
  const num = (name: string) => {
    const value = text(name);
    if (value === null) return null;
    const n = Number(value.replace(/[\s,]/g, ""));
    return Number.isFinite(n) ? n : value;
  };
  return {
    title: String(data.get("title") ?? ""),
    slug: text("slug"),
    stockNumber: text("stockNumber"),
    brand: text("brand"),
    model: text("model"),
    year: num("year"),
    condition: text("condition"),
    price: num("price"),
    mileage: num("mileage"),
    fuelType: text("fuelType"),
    transmission: text("transmission"),
    bodyType: text("bodyType"),
    engineCapacityCc: text("fuelType") === "Electric" ? null : num("engineCapacityCc"),
    engine: text("engine"),
    drivetrain: text("drivetrain"),
    exteriorColour: text("exteriorColour"),
    seats: num("seats"),
    description: text("description"),
    features: String(data.get("features") ?? "")
      .split("\n")
      .map((f) => f.trim())
      .filter(Boolean),
    images: images.map(({ publicId, alt, isPrimary }) => ({ publicId, alt, isPrimary })),
    featured: data.get("featured") === "on",
    featuredOrder: num("featuredOrder"),
    seo: { metaTitle: text("seo.metaTitle"), metaDescription: text("seo.metaDescription") },
  };
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="border-line bg-ink-900 rounded-card space-y-4 border p-5 sm:p-6">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="text-text-subtle mt-0.5 text-sm">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}

function Options({ values, placeholder }: { values: readonly string[]; placeholder: string }) {
  return (
    <>
      <option value="">{placeholder}</option>
      {values.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </>
  );
}

export function CarEditor({
  car,
  regional,
  uploadsEnabled,
  openTestDrives = 0,
  publicationIssues = [],
}: {
  car: AdminCar | null;
  regional: Regional;
  uploadsEnabled: boolean;
  openTestDrives?: number;
  publicationIssues?: PublicationIssue[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [confirmDialog, confirm] = useConfirm();
  const [images, setImagesState] = useState<EditorImage[]>(
    () =>
      car?.images.map(({ publicId, url, alt, isPrimary }) => ({ publicId, url, alt, isPrimary })) ??
      [],
  );
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [title, setTitle] = useState(car?.title ?? "");
  const [fuelType, setFuelType] = useState(car?.fuelType ?? "");
  const [featured, setFeatured] = useState(car?.featured ?? false);

  const setImages: typeof setImagesState = (update) => {
    setImagesState(update);
    setDirty(true);
  };

  // Unsaved changes are not lost by closing the tab by accident.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploading) return;
    setSaving(true);
    setError(null);
    setFields({});
    setConflict(false);

    const payload = readPayload(event.currentTarget, images);
    const result = car
      ? await adminFetch<AdminCar>(`${CARS_API}/${car.id}`, {
          method: "PATCH",
          body: { ...payload, expectedUpdatedAt: car.updatedAt },
        })
      : await adminFetch<AdminCar>(CARS_API, { method: "POST", body: payload });

    if (result.ok) {
      setDirty(false);
      if (car) {
        toast({ message: "Changes saved" });
        router.refresh(); // the page remounts this editor with the saved listing
      } else {
        toast({ message: "Draft created" });
        router.push(`/admin/cars/${result.data.id}`);
      }
      return;
    }
    setSaving(false);
    setError(result.message);
    setFields(result.fields);
    if (result.status === 409 && Object.keys(result.fields).length === 0) setConflict(true);
    if (result.status === 404) router.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const v = car ?? undefined;
  const unitLabel = regional.mileageUnit === "mi" ? "miles" : "km";

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      {confirmDialog}
      <form
        ref={formRef}
        onSubmit={onSubmit}
        onChange={() => setDirty(true)}
        noValidate
        className="min-w-0 space-y-6"
      >
        {error && (
          <FormAlert>
            <p>{error}</p>
            {fields.publication && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5">
                {fields.publication.split("\n").map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
            {conflict && (
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                onClick={() => router.refresh()}
              >
                Reload the latest version
              </Button>
            )}
          </FormAlert>
        )}

        <Section title="Basics">
          <TextField
            label="Title"
            name="title"
            required
            minLength={3}
            maxLength={120}
            defaultValue={v?.title}
            onChange={(e) => setTitle(e.target.value)}
            hint="Shown on cards and the vehicle page, e.g. “2021 Toyota Corolla 1.8 Hybrid”."
            error={fields.title}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Brand"
              name="brand"
              maxLength={60}
              defaultValue={v?.brand}
              error={fields.brand}
            />
            <TextField
              label="Model"
              name="model"
              maxLength={60}
              defaultValue={v?.model}
              error={fields.model}
            />
            <TextField
              label="Year"
              name="year"
              inputMode="numeric"
              defaultValue={v?.year}
              error={fields.year}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Condition"
              name="condition"
              defaultValue={v?.condition ?? ""}
              error={fields.condition}
            >
              <Options values={CONDITIONS} placeholder="Not set" />
            </SelectField>
            <TextField
              label="Stock number"
              name="stockNumber"
              maxLength={40}
              optional
              defaultValue={v?.stockNumber}
              hint="Internal reference. Never shown publicly."
              error={fields.stockNumber}
            />
          </div>
        </Section>

        <Section title="Price and mileage">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Price (${regional.currency})`}
              name="price"
              inputMode="numeric"
              defaultValue={v?.price}
              hint="Whole amount, no decimals."
              error={fields.price}
            />
            <TextField
              label={`Mileage (${unitLabel})`}
              name="mileage"
              inputMode="numeric"
              defaultValue={v?.mileage}
              hint="Required to publish a used vehicle."
              error={fields.mileage}
            />
          </div>
        </Section>

        <Section title="Specifications">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Fuel type"
              name="fuelType"
              defaultValue={v?.fuelType ?? ""}
              onChange={(e) => setFuelType(e.target.value)}
              error={fields.fuelType}
            >
              <Options values={FUEL_TYPES} placeholder="Not set" />
            </SelectField>
            <SelectField
              label="Transmission"
              name="transmission"
              defaultValue={v?.transmission ?? ""}
              error={fields.transmission}
            >
              <Options values={TRANSMISSIONS} placeholder="Not set" />
            </SelectField>
            <SelectField
              label="Body type"
              name="bodyType"
              optional
              defaultValue={v?.bodyType ?? ""}
              error={fields.bodyType}
            >
              <Options values={BODY_TYPES} placeholder="Not set" />
            </SelectField>
            <SelectField
              label="Drivetrain"
              name="drivetrain"
              optional
              defaultValue={v?.drivetrain ?? ""}
              error={fields.drivetrain}
            >
              <Options values={DRIVETRAINS} placeholder="Not set" />
            </SelectField>
            {fuelType === "Electric" ? (
              <p className="text-text-subtle self-end pb-3 text-sm">
                Engine capacity: not applicable to electric vehicles.
              </p>
            ) : (
              <TextField
                label="Engine capacity (cc)"
                name="engineCapacityCc"
                inputMode="numeric"
                optional
                defaultValue={v?.engineCapacityCc}
                error={fields.engineCapacityCc}
              />
            )}
            <TextField
              label="Engine"
              name="engine"
              maxLength={80}
              optional
              defaultValue={v?.engine}
              error={fields.engine}
            />
            <TextField
              label="Exterior colour"
              name="exteriorColour"
              maxLength={40}
              optional
              defaultValue={v?.exteriorColour}
              error={fields.exteriorColour}
            />
            <TextField
              label="Seats"
              name="seats"
              inputMode="numeric"
              optional
              defaultValue={v?.seats}
              error={fields.seats}
            />
          </div>
        </Section>

        <Section title="Description and features">
          <TextAreaField
            label="Description"
            name="description"
            maxLength={5000}
            rows={8}
            defaultValue={v?.description}
            hint="Plain text. Line breaks are kept; HTML is not rendered."
            error={fields.description}
          />
          <TextAreaField
            label="Features"
            name="features"
            optional
            rows={6}
            defaultValue={v?.features.join("\n")}
            hint="One per line, up to 50 (60 characters each)."
            error={fields.features}
          />
        </Section>

        <Section
          title="Images"
          description="The primary image is shown on cards and first in the gallery."
        >
          <ImageManager
            images={images}
            setImages={setImages}
            uploadsEnabled={uploadsEnabled}
            title={title}
            error={fields.images}
            confirm={confirm}
            onBusyChange={setUploading}
          />
        </Section>

        <Section
          title="Featured"
          description="Featured cars appear on the homepage while Available or Reserved."
        >
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="featured"
              defaultChecked={v?.featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="accent-electric-500 size-4"
            />
            Feature this car
          </label>
          {featured && (
            <TextField
              label="Featured order"
              name="featuredOrder"
              inputMode="numeric"
              optional
              defaultValue={v?.featuredOrder}
              hint="Lower numbers come first. Cars without a number follow, newest first."
              error={fields.featuredOrder}
              className="max-w-40"
            />
          )}
        </Section>

        <Section title="Search engines and web address">
          <TextField
            label="Meta title"
            name="seo.metaTitle"
            maxLength={70}
            optional
            defaultValue={v?.seo.metaTitle}
            hint="Defaults to the vehicle title."
            error={fields["seo.metaTitle"]}
          />
          <TextAreaField
            label="Meta description"
            name="seo.metaDescription"
            maxLength={160}
            optional
            rows={2}
            className="min-h-0"
            defaultValue={v?.seo.metaDescription}
            hint="Up to 160 characters. Defaults to a summary of the car."
            error={fields["seo.metaDescription"]}
          />
          <TextField
            label="Web address (slug)"
            name="slug"
            maxLength={100}
            optional={!car}
            defaultValue={v?.slug}
            hint={
              car
                ? "Changing it keeps the old address working as a redirect."
                : "Leave empty to generate one from the brand, model and year."
            }
            error={fields.slug}
          />
        </Section>

        <div className="bg-ink-950/90 border-line sticky bottom-0 z-10 -mx-4 flex items-center justify-end gap-3 border-t px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
          {dirty && <span className="text-text-subtle mr-auto text-sm">Unsaved changes</span>}
          <Link href="/admin/cars" className={buttonClasses("ghost")}>
            {car ? "Back to list" : "Cancel"}
          </Link>
          <Button type="submit" disabled={saving || uploading}>
            {saving ? "Saving…" : uploading ? "Uploading…" : car ? "Save changes" : "Create draft"}
          </Button>
        </div>
      </form>

      {car && (
        <CarSidePanel
          car={car}
          dirty={dirty}
          openTestDrives={openTestDrives}
          publicationIssues={publicationIssues}
          confirm={confirm}
          regional={regional}
        />
      )}
    </div>
  );
}
