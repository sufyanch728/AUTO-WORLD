"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatusBadge } from "@/components/cars/status-badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { CAR_TRANSITIONS, type CarStatus } from "@/config/constants";
import { carHref } from "@/config/inventory";
import type { AdminCar } from "@/services/admin-cars";
import type { PublicationIssue } from "@/validations/car";
import { adminFetch } from "../api-client";
import type { ConfirmOptions } from "../confirm-dialog";

/**
 * Status, publication checklist, preview, delete and history for one listing
 * (FR-ADM-005, 007, 009, 010, 011, 012, BR-017).
 */

const PUBLIC: CarStatus[] = ["Available", "Reserved", "Sold"];

const ACTION_LABEL: Record<CarStatus, Partial<Record<CarStatus, string>>> = {
  Draft: {
    Available: "Publish",
    Reserved: "Publish as reserved",
    Sold: "Publish as sold",
    Archived: "Archive",
  },
  Available: { Reserved: "Mark reserved", Sold: "Mark sold", Archived: "Archive" },
  Reserved: { Available: "Mark available", Sold: "Mark sold", Archived: "Archive" },
  Sold: { Available: "Mark available again", Archived: "Archive" },
  Archived: { Draft: "Restore as draft" },
};

const formatWhen = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );

export function CarSidePanel({
  car,
  dirty,
  openTestDrives,
  publicationIssues,
  confirm,
}: {
  car: AdminCar;
  dirty: boolean;
  openTestDrives: number;
  publicationIssues: PublicationIssue[];
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);

  const targets = CAR_TRANSITIONS[car.status];
  const canPublish = publicationIssues.length === 0;

  async function changeStatus(to: CarStatus) {
    setError(null);
    setMissing([]);
    if (dirty) {
      setError("Save or discard your changes before changing the status.");
      return;
    }
    const leavingAvailable = car.status === "Available" && to !== "Available";
    const needsConfirm =
      to === "Sold" || to === "Archived" || (leavingAvailable && openTestDrives > 0);
    if (needsConfirm) {
      const ok = await confirm({
        title: `${ACTION_LABEL[car.status][to]}?`,
        body: (
          <>
            {to === "Sold" && (
              <p>The listing will show as Sold and stop accepting test-drive requests.</p>
            )}
            {to === "Archived" && (
              <p>
                The listing will be removed from the website. You can restore it as a draft later.
              </p>
            )}
            {leavingAvailable && openTestDrives > 0 && (
              <p className="text-warning">
                This car has {openTestDrives} open test-drive request
                {openTestDrives === 1 ? "" : "s"}. They are not cancelled automatically: contact the
                customer{openTestDrives === 1 ? "" : "s"} and update{" "}
                {openTestDrives === 1 ? "it" : "them"} in Test drives.
              </p>
            )}
          </>
        ),
        confirmLabel: ACTION_LABEL[car.status][to] ?? "Confirm",
        tone: to === "Sold" || to === "Archived" ? "danger" : "primary",
      });
      if (!ok) return;
    }

    setBusy(true);
    const result = await adminFetch<{ openTestDrives: number }>(
      `/api/admin/cars/${car.id}/status`,
      {
        method: "POST",
        body: { to, note: note.trim() || undefined, expectedUpdatedAt: car.updatedAt },
      },
    );
    setBusy(false);
    if (result.ok) {
      setNote("");
      toast({
        message: `Status changed to ${to}`,
        ...(result.data.openTestDrives > 0 && { tone: "warning" as const }),
      });
      router.refresh();
      return;
    }
    setError(result.message);
    if (result.fields.publication) setMissing(result.fields.publication.split("\n"));
  }

  async function onDelete() {
    const ok = await confirm({
      title: "Delete this listing?",
      body: (
        <>
          <p>This cannot be undone. Its images are deleted too.</p>
          <p>
            If customers have sent enquiries or test-drive requests about it, it is archived instead
            so those records keep their vehicle details.
          </p>
        </>
      ),
      confirmLabel: "Delete listing",
    });
    if (!ok) return;
    setBusy(true);
    const result = await adminFetch<{ result: "deleted" | "archived" }>(
      `/api/admin/cars/${car.id}`,
      {
        method: "DELETE",
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (result.data.result === "deleted") {
      toast({ message: "Listing deleted" });
      router.push("/admin/cars");
    } else {
      toast({
        message: "The listing has customer records, so it was archived instead",
        tone: "warning",
      });
      router.refresh();
    }
  }

  return (
    <aside className="space-y-6 xl:sticky xl:top-6 xl:self-start">
      <section
        aria-labelledby="status-title"
        className="border-line bg-ink-900 rounded-card space-y-4 border p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="status-title" className="font-semibold">
            Status
          </h2>
          <StatusBadge status={car.status} />
        </div>

        {car.status === "Draft" && (
          <div className="text-sm">
            {canPublish ? (
              <p className="text-success">Ready to publish.</p>
            ) : (
              <>
                <p className="font-medium">Needed before publishing:</p>
                <ul className="text-text-muted mt-1 list-disc space-y-0.5 pl-5">
                  {publicationIssues.map((i) => (
                    <li key={i.field + i.message}>
                      {i.message.replace(" is required to publish", "")}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {car.status === "Available" && openTestDrives > 0 && (
          <p className="text-text-muted text-sm">
            {openTestDrives} open test-drive request{openTestDrives === 1 ? "" : "s"}.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="border-danger/40 bg-danger/10 rounded-xl border px-3 py-2 text-sm"
          >
            <p>{error}</p>
            {missing.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="status-note" className="text-sm font-medium">
            Note <span className="text-text-subtle font-normal">(optional, kept in history)</span>
          </label>
          <textarea
            id="status-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            className="bg-ink-950 border-line focus:border-electric-400 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-2">
          {targets.map((to) => {
            const blocked = PUBLIC.includes(to) && car.status === "Draft" && !canPublish;
            return (
              <Button
                key={to}
                variant={to === "Available" && car.status === "Draft" ? "primary" : "secondary"}
                disabled={busy || blocked}
                onClick={() => changeStatus(to)}
              >
                {ACTION_LABEL[car.status][to] ?? to}
              </Button>
            );
          })}
        </div>
      </section>

      <section className="border-line bg-ink-900 rounded-card flex flex-col gap-2 border p-5">
        <Link
          href={`/admin/preview/cars/${car.id}`}
          target="_blank"
          className={buttonClasses("secondary")}
        >
          Preview ↗
        </Link>
        {PUBLIC.includes(car.status) && (
          <Link href={carHref(car.slug)} target="_blank" className={buttonClasses("ghost")}>
            View on website ↗
          </Link>
        )}
      </section>

      <section
        aria-labelledby="history-title"
        className="border-line bg-ink-900 rounded-card border p-5"
      >
        <h2 id="history-title" className="font-semibold">
          History
        </h2>
        <ol className="mt-3 space-y-3 text-sm">
          {[...car.statusHistory].reverse().map((h, i) => (
            <li key={`${h.changedAt}-${i}`} className="border-line border-l-2 pl-3">
              <p>
                {h.from ? (
                  <>
                    {h.from} → <span className="font-medium">{h.to}</span>
                  </>
                ) : (
                  <>
                    Created as <span className="font-medium">{h.to}</span>
                  </>
                )}
              </p>
              <p className="text-text-subtle text-xs">
                {formatWhen(h.changedAt)}
                {h.changedBy ? ` · ${h.changedBy}` : " · System"}
              </p>
              {h.note && <p className="text-text-muted mt-1 whitespace-pre-line">{h.note}</p>}
            </li>
          ))}
        </ol>
        <p className="text-text-subtle mt-4 text-xs">
          Created {formatWhen(car.createdAt)} · Last saved {formatWhen(car.updatedAt)}
        </p>
      </section>

      <section className="border-danger/30 rounded-card border p-5">
        <h2 className="font-semibold">Delete listing</h2>
        <p className="text-text-subtle mt-1 text-sm">
          Listings with enquiries or test-drive requests are archived instead.
        </p>
        <Button variant="danger" size="sm" className="mt-3" disabled={busy} onClick={onDelete}>
          Delete…
        </Button>
      </section>
    </aside>
  );
}
