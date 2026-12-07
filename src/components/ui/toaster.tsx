"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * Short status messages (e.g. "Added to comparison", FR-COMP-002's limit message),
 * announced politely to screen readers. Call toast() from any client component.
 */

type ToastInput = {
  message: string;
  tone?: "info" | "warning";
  action?: { label: string; href: string };
};
type ToastItem = ToastInput & { id: number };

const TOAST_EVENT = "cd:toast";
let nextId = 1;

export function toast(input: ToastInput): void {
  window.dispatchEvent(new CustomEvent<ToastInput>(TOAST_EVENT, { detail: input }));
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const onToast = (event: Event) => {
      const item = { ...(event as CustomEvent<ToastInput>).detail, id: nextId++ };
      setItems((current) => [...current.slice(-2), item]);
      const timer = setTimeout(() => {
        setItems((current) => current.filter((t) => t.id !== item.id));
        timers.delete(timer);
      }, 5000);
      timers.add(timer);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex w-full max-w-md items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-sm shadow-lg backdrop-blur ${
            t.tone === "warning"
              ? "border-warning/40 bg-ink-900/95 text-text"
              : "border-line bg-ink-900/95 text-text"
          }`}
        >
          <span>{t.message}</span>
          <span className="flex shrink-0 items-center gap-3">
            {t.action && (
              <Link
                href={t.action.href}
                className="text-electric-300 font-semibold hover:underline"
              >
                {t.action.label}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setItems((current) => current.filter((x) => x.id !== t.id))}
              className="text-text-subtle hover:text-text"
              aria-label="Dismiss"
            >
              ×
            </button>
          </span>
        </div>
      ))}
    </div>
  );
}
