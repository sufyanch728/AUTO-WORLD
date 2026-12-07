"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { adminFetch } from "../api-client";
import { useConfirm, type ConfirmOptions } from "../confirm-dialog";

/**
 * Status actions, internal note and delete for one enquiry or test-drive request
 * (FR-CRM-003, 006, 009, 010). Every request carries the version this page loaded.
 */

export type LeadAction = {
  to: string;
  label: string;
  primary?: boolean;
  /** Asked before the change is sent. */
  confirm?: ConfirmOptions;
  /** Shown instead of allowing the action. */
  disabledReason?: string;
};

export function LeadActions({
  endpoint,
  listHref,
  noun,
  updatedAt,
  actions,
  adminNote,
  finalMessage,
}: {
  endpoint: string;
  listHref: string;
  noun: string;
  updatedAt: string;
  actions: LeadAction[];
  adminNote?: string;
  /** Shown when no further status change is possible. */
  finalMessage?: string;
}) {
  const router = useRouter();
  const [confirmDialog, confirm] = useConfirm();
  const [statusNote, setStatusNote] = useState("");
  const [note, setNote] = useState(adminNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  // The version the next request carries: the newest of the loaded page and our own last
  // successful change, so a second change made before router.refresh() lands isn't refused
  // as a conflict with ourselves.
  const [version, setVersion] = useState(updatedAt);
  const [loadedVersion, setLoadedVersion] = useState(updatedAt);
  if (updatedAt !== loadedVersion) {
    setLoadedVersion(updatedAt);
    setVersion(updatedAt);
  }

  async function send(body: Record<string, unknown>, success: string): Promise<void> {
    setBusy(true);
    setError(null);
    let result = await adminFetch<{ updatedAt?: string }>(endpoint, {
      method: "PATCH",
      body: { ...body, expectedUpdatedAt: version },
    });
    // FR-CRM-009: an overlapping confirmation needs an explicit second confirmation.
    if (!result.ok && result.fields.overlap) {
      const ok = await confirm({
        title: "Overlapping test drive",
        body: <p>{result.fields.overlap}</p>,
        confirmLabel: "Confirm anyway",
        tone: "primary",
      });
      if (!ok) {
        setBusy(false);
        return;
      }
      result = await adminFetch(endpoint, {
        method: "PATCH",
        body: { ...body, confirmOverlap: true, expectedUpdatedAt: version },
      });
    }
    setBusy(false);
    if (result.ok) {
      if (result.data.updatedAt) setVersion(result.data.updatedAt);
      toast({ message: success });
      router.refresh();
      return;
    }
    setError(result.message);
    setStale(result.status === 409);
    if (result.status === 404) router.push(listHref);
  }

  async function onAction(action: LeadAction) {
    if (action.confirm && !(await confirm(action.confirm))) return;
    await send(
      { status: action.to, note: statusNote.trim() || undefined },
      `Marked ${action.to.toLowerCase()}`,
    );
  }

  async function onDelete() {
    const ok = await confirm({
      title: `Delete this ${noun} permanently?`,
      body: (
        <p>
          The customer&apos;s details and message are removed and cannot be recovered. Use this for
          data-deletion requests.
        </p>
      ),
      confirmLabel: "Delete permanently",
    });
    if (!ok) return;
    setBusy(true);
    const result = await adminFetch(endpoint, { method: "DELETE" });
    setBusy(false);
    if (result.ok || result.status === 404) {
      toast({ message: `The ${noun} was deleted` });
      router.push(listHref);
      return;
    }
    setError(result.message);
  }

  return (
    <div className="space-y-6">
      {confirmDialog}

      {error && (
        <div
          role="alert"
          className="border-danger/40 bg-danger/10 rounded-xl border px-4 py-3 text-sm"
        >
          <p>{error}</p>
          {stale && (
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => router.refresh()}>
              Reload
            </Button>
          )}
        </div>
      )}

      <section
        aria-labelledby="actions-title"
        className="border-line bg-ink-900 rounded-card space-y-4 border p-5"
      >
        <h2 id="actions-title" className="font-semibold">
          Update status
        </h2>
        {actions.length === 0 ? (
          <p className="text-text-subtle text-sm">{finalMessage ?? "No further status changes."}</p>
        ) : (
          <>
            <div className="space-y-1.5">
              <label htmlFor="status-note" className="text-sm font-medium">
                Note{" "}
                <span className="text-text-subtle font-normal">(optional, kept in history)</span>
              </label>
              <textarea
                id="status-note"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                maxLength={500}
                rows={2}
                className="bg-ink-950 border-line focus:border-electric-400 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-2">
              {actions.map((a) => (
                <div key={a.to}>
                  <Button
                    variant={a.primary ? "primary" : "secondary"}
                    className="w-full"
                    disabled={busy || Boolean(a.disabledReason)}
                    aria-describedby={a.disabledReason ? `why-${a.to}` : undefined}
                    onClick={() => onAction(a)}
                  >
                    {a.label}
                  </Button>
                  {a.disabledReason && (
                    <p id={`why-${a.to}`} className="text-text-subtle mt-1 text-xs">
                      {a.disabledReason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section
        aria-labelledby="note-title"
        className="border-line bg-ink-900 rounded-card space-y-3 border p-5"
      >
        <h2 id="note-title" className="font-semibold">
          Internal note
        </h2>
        <label htmlFor="admin-note" className="sr-only">
          Internal note
        </label>
        <textarea
          id="admin-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          rows={4}
          aria-describedby="admin-note-hint"
          className="bg-ink-950 border-line focus:border-electric-400 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
        />
        <p id="admin-note-hint" className="text-text-subtle text-xs">
          For your team only; never shown to the customer. Up to 1,000 characters.
        </p>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || note.trim() === (adminNote ?? "")}
          onClick={() => send({ adminNote: note.trim() || null }, "Note saved")}
        >
          Save note
        </Button>
      </section>

      <section className="border-danger/30 rounded-card border p-5">
        <h2 className="font-semibold">Delete</h2>
        <p className="text-text-subtle mt-1 text-sm">
          For data-deletion requests. This cannot be undone.
        </p>
        <Button variant="danger" size="sm" className="mt-3" disabled={busy} onClick={onDelete}>
          Delete permanently…
        </Button>
      </section>
    </div>
  );
}
