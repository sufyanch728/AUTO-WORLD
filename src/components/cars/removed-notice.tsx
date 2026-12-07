/** FR-COMP-006, FR-FAV-002: listings that stopped being public are removed with a notice. */
export function RemovedNotice({ count, list }: { count: number; list: string }) {
  return (
    <div
      role="status"
      className="border-warning/40 bg-warning/10 rounded-xl border px-4 py-3 text-sm"
    >
      {count === 1
        ? `One car is no longer available and was removed from your ${list}.`
        : `${count} cars are no longer available and were removed from your ${list}.`}
    </div>
  );
}
