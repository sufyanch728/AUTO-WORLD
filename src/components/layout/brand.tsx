import Link from "next/link";

/**
 * Dealership wordmark (FR-UI-002). A configured logo image replaces the mark
 * once Cloudinary settings exist (Phase 9).
 */
export function Brand({ name }: { name: string }) {
  return (
    // Named by its visible wordmark (WCAG 2.5.3, label in name); the initial is decorative.
    <Link href="/" className="group flex items-center gap-2.5 rounded-md">
      <span
        aria-hidden
        className="from-electric-500 to-neon shadow-glow text-ink-950 grid size-8 place-items-center rounded-lg bg-linear-to-br text-sm font-bold"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="text-lg font-bold tracking-tight">{name}</span>
    </Link>
  );
}
