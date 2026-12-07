import { useId } from "react";
import { cn } from "@/lib/cn";

/**
 * Accessible form fields: visible labels, hints and errors tied to inputs (NFR-UX).
 * Ids are unique per field instance, so two forms on one page (the vehicle page has an
 * enquiry and a test-drive form) never point a label at the other form's input.
 */

const control =
  "bg-ink-950 border-line text-text placeholder:text-text-subtle/70 w-full rounded-xl border px-4 py-3 text-base transition-colors focus:border-electric-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-400/40 aria-invalid:border-danger disabled:opacity-60";

type FieldBase = {
  label: string;
  name: string;
  error?: string;
  hint?: React.ReactNode;
  optional?: boolean;
};

type FieldIds = { id: string; hint: string; error: string };

function useFieldIds(name: string): FieldIds {
  const id = `f-${name}-${useId().replace(/[^\w-]/g, "")}`;
  return { id, hint: `${id}-hint`, error: `${id}-error` };
}

function Wrapper({
  label,
  ids,
  error,
  hint,
  optional,
  children,
}: Omit<FieldBase, "name"> & { ids: FieldIds; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={ids.id}
        className="flex items-baseline justify-between gap-2 text-sm font-medium"
      >
        {label}
        {optional && <span className="text-text-subtle text-xs font-normal">Optional</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={ids.hint} className="text-text-subtle text-xs">
          {hint}
        </p>
      )}
      {error && (
        <p id={ids.error} className="text-danger text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(ids: FieldIds, error?: string, hint?: React.ReactNode) {
  return error ? ids.error : hint ? ids.hint : undefined;
}

export function TextField({
  label,
  name,
  error,
  hint,
  optional,
  className,
  ...props
}: FieldBase & Omit<React.ComponentProps<"input">, "name">) {
  const ids = useFieldIds(name);
  return (
    <Wrapper label={label} ids={ids} error={error} hint={hint} optional={optional}>
      <input
        id={ids.id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, error, hint)}
        className={cn(control, className)}
        {...props}
      />
    </Wrapper>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  hint,
  optional,
  className,
  ...props
}: FieldBase & Omit<React.ComponentProps<"textarea">, "name">) {
  const ids = useFieldIds(name);
  return (
    <Wrapper label={label} ids={ids} error={error} hint={hint} optional={optional}>
      <textarea
        id={ids.id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, error, hint)}
        className={cn(control, "min-h-32 resize-y", className)}
        {...props}
      />
    </Wrapper>
  );
}

export function SelectField({
  label,
  name,
  error,
  hint,
  optional,
  className,
  children,
  ...props
}: FieldBase & Omit<React.ComponentProps<"select">, "name">) {
  const ids = useFieldIds(name);
  return (
    <Wrapper label={label} ids={ids} error={error} hint={hint} optional={optional}>
      <select
        id={ids.id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, error, hint)}
        className={cn(control, "appearance-none", className)}
        {...props}
      >
        {children}
      </select>
    </Wrapper>
  );
}

/** Hidden from people (and assistive technology); bots that fill every field reveal themselves. */
export function Honeypot({ name }: { name: string }) {
  const id = `hp-${name}-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label htmlFor={id}>Leave this field empty</label>
      <input id={id} type="text" name={name} tabIndex={-1} autoComplete="off" defaultValue="" />
    </div>
  );
}

export function FormAlert({
  children,
  tone = "danger",
}: {
  children: React.ReactNode;
  tone?: "danger" | "info";
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-4 py-3 text-sm",
        tone === "danger"
          ? "border-danger/40 bg-danger/10"
          : "border-electric-500/30 bg-electric-500/10",
      )}
    >
      {children}
    </div>
  );
}
