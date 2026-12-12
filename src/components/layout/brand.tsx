import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";

type BrandLogo = { url: string } | null | undefined;

/**
 * Dealership mark and name (FR-UI-002). The logo from Settings takes the place of the
 * initial badge; the name stays beside it, so the link is always named by visible text
 * (WCAG 2.5.3) and the logo itself is decorative.
 */
export function Brand({ name, logo }: { name: string; logo?: BrandLogo }) {
  return (
    <Link href="/" className="group flex items-center gap-2 rounded-md lg:gap-2.5">
      {logo?.url ? (
        <AppImage
          src={logo.url}
          alt=""
          width={40}
          height={40}
          className="size-8 shrink-0 object-contain lg:size-10"
        />
      ) : (
        <span
          aria-hidden
          className="from-electric-500 to-neon shadow-glow text-ink-950 grid size-8 place-items-center rounded-lg bg-linear-to-br text-sm font-bold"
        >
          {name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="text-base font-bold tracking-tight lg:text-lg">{name}</span>
    </Link>
  );
}
