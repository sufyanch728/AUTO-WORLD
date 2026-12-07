"use client";

import { Suspense, useEffect, useId, useState } from "react";
import { ActiveNavList, NavList } from "./nav-list";

/** Disclosure menu for screens narrower than 768 px (FR-UI-004). */
export function MobileNav({ contactSlot }: { contactSlot?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="text-text hover:bg-navy-850 grid size-11 place-items-center rounded-full"
      >
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>

      <div
        id={panelId}
        hidden={!open}
        // Close after choosing a destination.
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setOpen(false);
        }}
        className="border-line bg-ink-950/98 absolute inset-x-0 top-full border-b px-4 pt-3 pb-6 shadow-2xl"
      >
        <nav aria-label="Main">
          <Suspense fallback={<NavList activePath={null} orientation="vertical" />}>
            <ActiveNavList orientation="vertical" />
          </Suspense>
        </nav>
        {contactSlot && <div className="mt-4">{contactSlot}</div>}
      </div>
    </div>
  );
}
