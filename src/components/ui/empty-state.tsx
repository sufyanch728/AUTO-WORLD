import { cn } from "@/lib/cn";

/** Shared empty / error / unavailable panel for data views (SRS 7.1, 13.1). */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "glass rounded-card flex flex-col items-center px-6 py-14 text-center",
        className,
      )}
    >
      <h2 className="text-xl font-semibold">{title}</h2>
      {description && <div className="text-text-muted mt-2 max-w-md">{description}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
