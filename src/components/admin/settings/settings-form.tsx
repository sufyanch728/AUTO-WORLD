"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FormAlert, SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { SOCIAL_LABELS, SOCIAL_NETWORKS } from "@/config/site-defaults";
import { formatDateTime, formatPrice } from "@/lib/format";
import type { SiteSettings } from "@/validations/site-settings";
import { adminFetch } from "../api-client";
import { useConfirm } from "../confirm-dialog";
import { ImageField } from "./image-field";
import { VideoField } from "./video-field";

/**
 * Site settings (SRS 5.12, FR-SET-001 to 007). Empty optional values hide the matching
 * feature on the site (FR-SET-005). Changing the currency asks for confirmation and
 * never converts stored prices (FR-SET-002).
 */

const WEEKDAYS = [
  { day: 1, label: "Monday" },
  { day: 2, label: "Tuesday" },
  { day: 3, label: "Wednesday" },
  { day: 4, label: "Thursday" },
  { day: 5, label: "Friday" },
  { day: 6, label: "Saturday" },
  { day: 0, label: "Sunday" },
] as const;

type Hours = SiteSettings["contact"]["openingHours"][number];

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="border-line bg-ink-900 rounded-card scroll-mt-6 space-y-4 border p-5 sm:p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="font-semibold">
          {title}
        </h2>
        {description && <p className="text-text-subtle mt-0.5 text-sm">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const num = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
const small =
  "bg-ink-950 border-line focus:border-electric-400 rounded-lg border px-3 py-2 text-sm focus:outline-none";

export function SettingsForm({
  initial,
  updatedAt,
  uploadsEnabled,
}: {
  initial: SiteSettings;
  updatedAt: string | null;
  uploadsEnabled: boolean;
}) {
  const router = useRouter();
  const [confirmDialog, confirm] = useConfirm();
  const [s, setS] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  // The version the next save carries: the newest of the loaded page and our own last save,
  // so saving again before router.refresh() lands isn't refused as a conflict with ourselves.
  const [version, setVersion] = useState(updatedAt);
  const [loadedVersion, setLoadedVersion] = useState(updatedAt);
  if (updatedAt !== loadedVersion) {
    setLoadedVersion(updatedAt);
    setVersion(updatedAt);
  }

  const timezones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update<G extends keyof SiteSettings>(group: G, patch: Partial<SiteSettings[G]>) {
    setS((current) => ({ ...current, [group]: { ...current[group], ...patch } }));
    setDirty(true);
  }
  const setHero = (patch: Partial<SiteSettings["content"]["hero"]>) =>
    update("content", { hero: { ...s.content.hero, ...patch } });

  // Opening hours: a weekday without an entry is not shown on the site.
  const hoursFor = (day: number) => s.contact.openingHours.find((h) => h.day === day);
  const setHours = (day: number, next: Hours | null) => {
    const others = s.contact.openingHours.filter((h) => h.day !== day);
    const list = next ? [...others, next] : others;
    const order = (d: number) => (d === 0 ? 7 : d);
    update("contact", { openingHours: list.sort((a, b) => order(a.day) - order(b.day)) });
  };
  const hoursError = (day: number) => {
    const index = s.contact.openingHours.findIndex((h) => h.day === day);
    if (index < 0) return undefined;
    const prefix = `contact.openingHours.${index}`;
    return Object.entries(fields).find(([k]) => k === prefix || k.startsWith(`${prefix}.`))?.[1];
  };

  const err = (path: string) => fields[path];

  async function save(confirmCurrencyChange = false): Promise<void> {
    setSaving(true);
    setError(null);
    setStale(false);
    const result = await adminFetch<{ updatedAt: string }>("/api/admin/settings", {
      method: "PATCH",
      body: { settings: s, expectedUpdatedAt: version, confirmCurrencyChange },
    });
    if (!result.ok && result.fields.confirmCurrencyChange) {
      setSaving(false);
      const ok = await confirm({
        title: "Change the currency?",
        body: <p>{result.fields.confirmCurrencyChange}</p>,
        confirmLabel: `Use ${s.regional.currency}`,
        tone: "primary",
      });
      if (ok) await save(true);
      return;
    }
    setSaving(false);
    if (result.ok) {
      setVersion(result.data.updatedAt);
      setDirty(false);
      toast({ message: "Settings saved. The website shows the changes now." });
      router.refresh();
      return;
    }
    setError(result.message);
    setFields(result.fields);
    setStale(result.status === 409);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const preview = (() => {
    try {
      return {
        price: formatPrice(4_250_000, s.regional),
        date: formatDateTime(new Date(), s.regional),
      };
    } catch {
      return null;
    }
  })();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!saving) void save();
      }}
      noValidate
      className="space-y-6"
    >
      {confirmDialog}
      {error && (
        <FormAlert>
          <p>{error}</p>
          {Object.keys(fields).length > 0 && !stale && (
            <ul className="mt-2 list-disc pl-5">
              {Object.entries(fields).map(([k, v]) => (
                <li key={k}>{v}</li>
              ))}
            </ul>
          )}
          {stale && (
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => router.refresh()}>
              Reload the latest settings
            </Button>
          )}
        </FormAlert>
      )}

      <Section id="identity" title="Dealership">
        <TextField
          label="Dealership name"
          name="dealershipName"
          value={s.identity.dealershipName}
          maxLength={80}
          onChange={(e) => update("identity", { dealershipName: e.target.value })}
          error={err("identity.dealershipName")}
        />
        <ImageField
          label="Logo"
          hint="Shown beside the dealership name in the header and footer, in place of the initial. A transparent PNG works best."
          value={s.identity.logo}
          onChange={(logo) => update("identity", { logo })}
          uploadsEnabled={uploadsEnabled}
          confirm={confirm}
          error={err("identity.logo")}
        />
        <TextAreaField
          label="About page text"
          name="aboutContent"
          optional
          rows={8}
          maxLength={10_000}
          value={s.identity.aboutContent}
          onChange={(e) => update("identity", { aboutContent: e.target.value })}
          hint="Plain text; blank lines start new paragraphs."
          error={err("identity.aboutContent")}
        />
      </Section>

      <Section
        id="contact"
        title="Contact details"
        description="Anything left empty is hidden on the website."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Phone"
            name="phone"
            type="tel"
            optional
            maxLength={32}
            value={s.contact.phone}
            onChange={(e) => update("contact", { phone: e.target.value })}
            error={err("contact.phone")}
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            optional
            maxLength={254}
            value={s.contact.email}
            onChange={(e) => update("contact", { email: e.target.value })}
            error={err("contact.email")}
          />
          <TextField
            label="WhatsApp number"
            name="whatsappNumber"
            optional
            placeholder="+923001234567"
            value={s.contact.whatsappNumber}
            onChange={(e) => update("contact", { whatsappNumber: e.target.value })}
            hint="International format. The WhatsApp button is hidden when empty."
            error={err("contact.whatsappNumber")}
          />
          <TextField
            label="Map embed URL"
            name="mapEmbedUrl"
            optional
            type="url"
            value={s.contact.mapEmbedUrl}
            onChange={(e) => update("contact", { mapEmbedUrl: e.target.value })}
            hint="The https address from the embed code of Google Maps, OpenStreetMap or Bing Maps."
            error={err("contact.mapEmbedUrl")}
          />
        </div>
        <TextAreaField
          label="Address"
          name="address"
          optional
          rows={2}
          className="min-h-0"
          maxLength={300}
          value={s.contact.address}
          onChange={(e) => update("contact", { address: e.target.value })}
          error={err("contact.address")}
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Opening hours</legend>
          <p className="text-text-subtle text-xs">
            Days set to “Not shown” are left out; leave all of them to hide opening hours.
          </p>
          <div className="divide-line divide-y">
            {WEEKDAYS.map(({ day, label }) => {
              const h = hoursFor(day);
              const mode = !h ? "hidden" : h.closed ? "closed" : "open";
              const rowError = hoursError(day);
              return (
                <div key={day} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="w-28 text-sm">{label}</span>
                  <label className="sr-only" htmlFor={`hours-${day}`}>
                    {label}
                  </label>
                  <select
                    id={`hours-${day}`}
                    value={mode}
                    className={small}
                    onChange={(e) => {
                      const v = e.target.value;
                      setHours(
                        day,
                        v === "hidden"
                          ? null
                          : v === "closed"
                            ? { day, closed: true }
                            : {
                                day,
                                closed: false,
                                open: h?.open ?? "09:00",
                                close: h?.close ?? "18:00",
                              },
                      );
                    }}
                  >
                    <option value="hidden">Not shown</option>
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                  {h && !h.closed && (
                    <>
                      <input
                        type="time"
                        aria-label={`${label} opening time`}
                        value={h.open ?? ""}
                        onChange={(e) => setHours(day, { ...h, open: e.target.value })}
                        className={small}
                      />
                      <span className="text-text-subtle text-sm">to</span>
                      <input
                        type="time"
                        aria-label={`${label} closing time`}
                        value={h.close ?? ""}
                        onChange={(e) => setHours(day, { ...h, close: e.target.value })}
                        className={small}
                      />
                    </>
                  )}
                  {rowError && <span className="text-danger text-sm">{rowError}</span>}
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Social links</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {SOCIAL_NETWORKS.map((n) => (
              <TextField
                key={n}
                label={SOCIAL_LABELS[n]}
                name={`social-${n}`}
                type="url"
                optional
                placeholder="https://"
                value={s.contact.socialLinks[n] ?? ""}
                onChange={(e) =>
                  update("contact", {
                    socialLinks: { ...s.contact.socialLinks, [n]: e.target.value },
                  })
                }
                error={err(`contact.socialLinks.${n}`)}
              />
            ))}
          </div>
        </fieldset>
      </Section>

      <Section
        id="regional"
        title="Currency, language and time"
        description="Used for every price and date on the website and in the admin."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Currency"
            name="currency"
            maxLength={3}
            value={s.regional.currency}
            onChange={(e) => update("regional", { currency: e.target.value.toUpperCase() })}
            hint="ISO 4217 code, e.g. PKR, USD, AED. Prices are not converted."
            error={err("regional.currency")}
          />
          <TextField
            label="Locale"
            name="locale"
            value={s.regional.locale}
            onChange={(e) => update("regional", { locale: e.target.value })}
            hint="Number and date format, e.g. en-PK, en-GB, ar-AE."
            error={err("regional.locale")}
          />
          <TextField
            label="Timezone"
            name="timezone"
            list="timezones"
            value={s.regional.timezone}
            onChange={(e) => update("regional", { timezone: e.target.value })}
            hint="IANA name, e.g. Asia/Karachi. Test-drive times use it."
            error={err("regional.timezone")}
          />
          <datalist id="timezones">
            {timezones.map((tz) => (
              <option key={tz} value={tz} />
            ))}
          </datalist>
          <TextField
            label="Default phone country"
            name="defaultCountry"
            maxLength={2}
            value={s.regional.defaultCountry}
            onChange={(e) =>
              update("regional", {
                defaultCountry:
                  e.target.value.toUpperCase() as SiteSettings["regional"]["defaultCountry"],
              })
            }
            hint="Two-letter code used for local phone numbers, e.g. PK."
            error={err("regional.defaultCountry")}
          />
          <SelectField
            label="Mileage unit"
            name="mileageUnit"
            value={s.regional.mileageUnit}
            onChange={(e) => update("regional", { mileageUnit: e.target.value as "km" | "mi" })}
          >
            <option value="km">Kilometres (km)</option>
            <option value="mi">Miles (mi)</option>
          </SelectField>
        </div>
        {preview && (
          <p className="text-text-subtle text-sm">
            Preview: <span className="text-text">{preview.price}</span> ·{" "}
            <span className="text-text">{preview.date}</span>
          </p>
        )}
      </Section>

      <Section id="inventory" title="Inventory">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={s.inventory.showSoldListings}
            onChange={(e) => update("inventory", { showSoldListings: e.target.checked })}
            className="accent-electric-500 mt-0.5 size-4"
          />
          <span>
            Show sold cars on the website
            <span className="text-text-subtle block text-xs">
              They keep a Sold badge and accept enquiries, but never test drives.
            </span>
          </span>
        </label>
        <TextField
          label="Featured cars on the homepage"
          name="featuredLimit"
          type="number"
          min={1}
          max={24}
          className="max-w-32"
          value={Number.isNaN(s.inventory.featuredLimit) ? "" : s.inventory.featuredLimit}
          onChange={(e) => update("inventory", { featuredLimit: num(e.target.value) })}
          hint="1 to 24."
          error={err("inventory.featuredLimit")}
        />
      </Section>

      <Section
        id="test-drives"
        title="Test-drive policy"
        description="Customers can only pick slots inside these rules."
      >
        <fieldset>
          <legend className="text-sm font-medium">Working days</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {WEEKDAYS.map(({ day, label }) => {
              const on = s.testDrivePolicy.workingDays.includes(day);
              return (
                <label
                  key={day}
                  className="border-line has-checked:border-electric-400 has-checked:bg-electric-500/15 flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={on}
                    className="sr-only"
                    onChange={() =>
                      update("testDrivePolicy", {
                        workingDays: on
                          ? s.testDrivePolicy.workingDays.filter((d) => d !== day)
                          : [...s.testDrivePolicy.workingDays, day],
                      })
                    }
                  />
                  {label.slice(0, 3)}
                </label>
              );
            })}
          </div>
          {err("testDrivePolicy.workingDays") && (
            <p className="text-danger mt-1 text-sm">{err("testDrivePolicy.workingDays")}</p>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="First slot starts"
            name="startTime"
            type="time"
            value={s.testDrivePolicy.startTime}
            onChange={(e) => update("testDrivePolicy", { startTime: e.target.value })}
            error={err("testDrivePolicy.startTime")}
          />
          <TextField
            label="Last slot ends"
            name="endTime"
            type="time"
            value={s.testDrivePolicy.endTime}
            onChange={(e) => update("testDrivePolicy", { endTime: e.target.value })}
            error={err("testDrivePolicy.endTime")}
          />
          <TextField
            label="Slot length (minutes)"
            name="slotMinutes"
            type="number"
            min={15}
            max={240}
            value={Number.isNaN(s.testDrivePolicy.slotMinutes) ? "" : s.testDrivePolicy.slotMinutes}
            onChange={(e) => update("testDrivePolicy", { slotMinutes: num(e.target.value) })}
            error={err("testDrivePolicy.slotMinutes")}
          />
          <TextField
            label="Minimum notice (hours)"
            name="minNoticeHours"
            type="number"
            min={0}
            max={168}
            value={
              Number.isNaN(s.testDrivePolicy.minNoticeHours) ? "" : s.testDrivePolicy.minNoticeHours
            }
            onChange={(e) => update("testDrivePolicy", { minNoticeHours: num(e.target.value) })}
            error={err("testDrivePolicy.minNoticeHours")}
          />
          <TextField
            label="Book up to (days ahead)"
            name="maxAdvanceDays"
            type="number"
            min={1}
            max={365}
            value={
              Number.isNaN(s.testDrivePolicy.maxAdvanceDays) ? "" : s.testDrivePolicy.maxAdvanceDays
            }
            onChange={(e) => update("testDrivePolicy", { maxAdvanceDays: num(e.target.value) })}
            error={err("testDrivePolicy.maxAdvanceDays")}
          />
        </div>
      </Section>

      <Section id="leads" title="Enquiries and test drives">
        <TextField
          label="Notification email"
          name="notificationEmail"
          type="email"
          optional
          value={s.leads.notificationEmail}
          onChange={(e) => update("leads", { notificationEmail: e.target.value })}
          hint="New enquiries and test-drive requests are emailed here. Never shown on the website."
          error={err("leads.notificationEmail")}
        />
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={s.leads.requireConsent}
            onChange={(e) => update("leads", { requireConsent: e.target.checked })}
            className="accent-electric-500 mt-0.5 size-4"
          />
          <span>
            Require a consent checkbox on forms
            <span className="text-text-subtle block text-xs">
              Customers must agree to be contacted before sending.
            </span>
          </span>
        </label>
      </Section>

      <Section id="content" title="Homepage content">
        <TextField
          label="Hero headline"
          name="headline"
          maxLength={120}
          value={s.content.hero.headline}
          onChange={(e) => setHero({ headline: e.target.value })}
          error={err("content.hero.headline")}
        />
        <TextAreaField
          label="Hero text"
          name="heroText"
          optional
          rows={3}
          className="min-h-0"
          maxLength={300}
          value={s.content.hero.text}
          onChange={(e) => setHero({ text: e.target.value })}
          error={err("content.hero.text")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Button label"
            name="ctaLabel"
            maxLength={40}
            value={s.content.hero.ctaLabel}
            onChange={(e) => setHero({ ctaLabel: e.target.value })}
            error={err("content.hero.ctaLabel")}
          />
        </div>

        <fieldset className="border-line space-y-5 rounded-xl border p-4">
          <legend className="px-1 text-sm font-semibold">Hero background</legend>
          <p className="text-text-subtle -mt-1 text-xs">
            Use an image, a video, or both. With both, the video plays over the image, and the image
            is shown while the video loads, on slow connections and to visitors who prefer reduced
            motion.
          </p>
          <ImageField
            label="Background image"
            value={s.content.hero.image}
            onChange={(image) => setHero({ image })}
            uploadsEnabled={uploadsEnabled}
            confirm={confirm}
            error={err("content.hero.image")}
          />
          <VideoField
            label="Background video"
            value={s.content.hero.videoUrl}
            onChange={(videoUrl) => setHero({ videoUrl })}
            uploadsEnabled={uploadsEnabled}
            confirm={confirm}
            error={err("content.hero.videoUrl")}
          />
        </fieldset>

        <ListEditor
          legend="Highlights"
          max={8}
          items={s.content.highlights}
          empty={{ title: "", text: "" }}
          onChange={(highlights) => update("content", { highlights })}
          errorFor={(i) =>
            Object.entries(fields).find(([k]) => k.startsWith(`content.highlights.${i}`))?.[1]
          }
          render={(item, set, i) => (
            <div className="grid flex-1 gap-2 sm:grid-cols-[14rem_1fr]">
              <input
                aria-label={`Highlight ${i + 1} title`}
                placeholder="Title"
                maxLength={60}
                value={item.title}
                onChange={(e) => set({ ...item, title: e.target.value })}
                className={small}
              />
              <input
                aria-label={`Highlight ${i + 1} text`}
                placeholder="Text (optional)"
                maxLength={200}
                value={item.text}
                onChange={(e) => set({ ...item, text: e.target.value })}
                className={small}
              />
            </div>
          )}
        />
        <ListEditor
          legend="Testimonials"
          max={12}
          items={s.content.testimonials}
          empty={{ author: "", quote: "" }}
          onChange={(testimonials) => update("content", { testimonials })}
          errorFor={(i) =>
            Object.entries(fields).find(([k]) => k.startsWith(`content.testimonials.${i}`))?.[1]
          }
          render={(item, set, i) => (
            <div className="grid flex-1 gap-2">
              <textarea
                aria-label={`Testimonial ${i + 1} quote`}
                placeholder="Quote"
                maxLength={500}
                rows={2}
                value={item.quote}
                onChange={(e) => set({ ...item, quote: e.target.value })}
                className={small}
              />
              <input
                aria-label={`Testimonial ${i + 1} author`}
                placeholder="Customer name"
                maxLength={80}
                value={item.author}
                onChange={(e) => set({ ...item, author: e.target.value })}
                className={small}
              />
            </div>
          )}
        />
      </Section>

      <div className="bg-ink-950/90 border-line sticky bottom-0 z-10 -mx-4 flex items-center justify-end gap-3 border-t px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
        {dirty && <span className="text-text-subtle mr-auto text-sm">Unsaved changes</span>}
        <Button type="submit" disabled={saving || !dirty}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}

function ListEditor<T>({
  legend,
  max,
  items,
  empty,
  onChange,
  render,
  errorFor,
}: {
  legend: string;
  max: number;
  items: T[];
  empty: T;
  onChange: (items: T[]) => void;
  render: (item: T, set: (item: T) => void, index: number) => React.ReactNode;
  errorFor: (index: number) => string | undefined;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        {legend}{" "}
        <span className="text-text-subtle font-normal">
          (optional, up to {max}; hidden when empty)
        </span>
      </legend>
      {items.map((item, i) => (
        <div key={i}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            {render(item, (next) => onChange(items.map((x, j) => (j === i ? next : x))), i)}
            <Button
              size="sm"
              variant="ghost"
              className="text-danger self-end sm:self-auto"
              aria-label={`Remove ${legend.toLowerCase()} ${i + 1}`}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              Remove
            </Button>
          </div>
          {errorFor(i) && <p className="text-danger mt-1 text-sm">{errorFor(i)}</p>}
        </div>
      ))}
      {items.length < max && (
        <Button size="sm" variant="secondary" onClick={() => onChange([...items, empty])}>
          Add {legend.toLowerCase().replace(/s$/, "")}
        </Button>
      )}
    </fieldset>
  );
}
