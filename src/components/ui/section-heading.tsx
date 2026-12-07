import { cn } from "@/lib/cn";

/** Eyebrow + title + optional action, used to open home page sections. */
export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  id,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="text-electric-400 text-xs font-semibold tracking-[0.25em] uppercase">
            {eyebrow}
          </p>
        )}
        <h2 id={id} className="mt-2 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          {title}
        </h2>
        {description && <p className="text-text-muted mt-2">{description}</p>}
      </div>
      {action}
    </div>
  );
}
