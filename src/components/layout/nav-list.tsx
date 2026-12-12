"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PUBLIC_NAV, isActivePath, type NavItem } from "@/config/navigation";
import { useListCount } from "@/lib/browser-lists";
import { cn } from "@/lib/cn";

type Orientation = "horizontal" | "vertical";

function CountBadge({ item }: { item: NavItem & { countOf: NonNullable<NavItem["countOf"]> } }) {
  const count = useListCount(item.countOf);
  return (
    <span
      className={cn(
        "ml-1.5 inline-grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] leading-5 font-semibold tabular-nums",
        count > 0 ? "bg-electric-500 text-ink-950" : "bg-navy-800 text-text-muted",
      )}
    >
      {count}
      <span className="sr-only"> {count === 1 ? "item" : "items"}</span>
    </span>
  );
}

/** Navigation links (FR-UI-001). Pure: the active route is passed in. */
export function NavList({
  activePath,
  orientation = "horizontal",
}: {
  activePath: string | null;
  orientation?: Orientation;
}) {
  return (
    <ul
      className={cn(
        "flex",
        orientation === "horizontal" ? "items-center lg:gap-1" : "flex-col gap-1",
      )}
    >
      {PUBLIC_NAV.map((item) => {
        const active = isActivePath(activePath, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center rounded-full text-sm font-medium transition-colors",
                orientation === "horizontal" ? "h-9 px-1.5 lg:px-3.5" : "h-12 px-4 text-base",
                active
                  ? "bg-electric-500/12 text-electric-300"
                  : "text-text-muted hover:bg-navy-850 hover:text-text",
              )}
            >
              {item.label}
              {item.countOf && <CountBadge item={{ ...item, countOf: item.countOf }} />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Reads the current path for the active state. usePathname can suspend on routes
 * with request-time params under Cache Components, so render it inside <Suspense>
 * with <NavList activePath={null} /> as the fallback.
 */
export function ActiveNavList({ orientation }: { orientation?: Orientation }) {
  return <NavList activePath={usePathname()} orientation={orientation} />;
}
