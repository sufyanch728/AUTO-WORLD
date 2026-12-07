/** Confirmation shown in place of a form once the server has accepted it (FR-ENQ-004). */
export function FormSuccess({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="border-success/40 bg-success/10 rounded-xl border p-6 text-center"
    >
      <span
        aria-hidden
        className="bg-success/20 text-success mx-auto grid size-12 place-items-center rounded-full text-2xl"
      >
        ✓
      </span>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <div className="text-text-muted mt-2 text-sm">{children}</div>
    </div>
  );
}
