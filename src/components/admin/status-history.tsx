import { formatDateTime } from "@/lib/format";

/**
 * Status history, newest first (FR-CRM-007, AC-023): previous and new status, the acting
 * administrator (or System), the time in the business timezone and the note.
 */

export type AdminRegional = { locale: string; timezone: string };

export type HistoryItem = {
  from: string | null;
  to: string;
  changedAt: string;
  changedBy: string | null;
  note?: string;
};

export function StatusHistory({
  entries,
  regional,
  createdLabel = "Created as",
  footer,
}: {
  entries: HistoryItem[];
  regional: AdminRegional;
  createdLabel?: string;
  footer?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="history-title"
      className="border-line bg-ink-900 rounded-card border p-5"
    >
      <h2 id="history-title" className="font-semibold">
        History
      </h2>
      {entries.length === 0 ? (
        <p className="text-text-subtle mt-3 text-sm">No status changes yet.</p>
      ) : (
        <ol className="mt-3 space-y-3 text-sm">
          {[...entries].reverse().map((h, i) => (
            <li key={`${h.changedAt}-${i}`} className="border-line border-l-2 pl-3">
              <p>
                {h.from ? (
                  <>
                    {h.from} → <span className="font-medium">{h.to}</span>
                  </>
                ) : (
                  <>
                    {createdLabel} <span className="font-medium">{h.to}</span>
                  </>
                )}
              </p>
              <p className="text-text-subtle text-xs">
                {formatDateTime(h.changedAt, regional)} · {h.changedBy ?? "System"}
              </p>
              {h.note && <p className="text-text-muted mt-1 whitespace-pre-line">{h.note}</p>}
            </li>
          ))}
        </ol>
      )}
      {footer && <p className="text-text-subtle mt-4 text-xs">{footer}</p>}
    </section>
  );
}
