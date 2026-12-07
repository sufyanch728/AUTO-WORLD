"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV, isActiveAdminPath } from "@/config/admin-nav";
import { cn } from "@/lib/cn";

const item = "rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors";

export function AdminNav() {
  const pathname = usePathname();
  return <NavLinks pathname={pathname} />;
}

/** Static version for the Suspense fallback (no active state). */
export function NavLinks({ pathname = null }: { pathname?: string | null }) {
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col">
      {ADMIN_NAV.map((link) => {
        const active = isActiveAdminPath(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              item,
              active
                ? "bg-electric-500/15 text-electric-300"
                : "text-text-muted hover:bg-navy-850 hover:text-text",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
