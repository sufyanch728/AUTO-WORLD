"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useTransition } from "react";
import { cn } from "@/lib/cn";

type InventoryNav = { navigate: (href: string) => void; isPending: boolean };

const InventoryNavContext = createContext<InventoryNav | null>(null);

/**
 * Shares one transition between the filters, the sort control and the results, so the
 * current results stay visible (dimmed) while the next set loads. The URL is the only
 * state (FR-CAT-011): Back and Forward restore earlier searches.
 */
export function InventoryTransition({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const navigate = (href: string) => startTransition(() => router.push(href, { scroll: false }));

  return <InventoryNavContext value={{ navigate, isPending }}>{children}</InventoryNavContext>;
}

export function useInventoryNav(): InventoryNav {
  const ctx = use(InventoryNavContext);
  if (!ctx) throw new Error("useInventoryNav must be used inside <InventoryTransition>");
  return ctx;
}

/** Wraps the results; dims them and announces loading while a new search runs. */
export function PendingResults({ children }: { children: React.ReactNode }) {
  const { isPending } = useInventoryNav();
  return (
    <div
      aria-busy={isPending}
      className={cn(
        "transition-opacity duration-200",
        isPending && "pointer-events-none opacity-50",
      )}
    >
      {children}
    </div>
  );
}
