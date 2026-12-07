"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Confirmation before a destructive or significant action (FR-ADM-009). A native modal
 * <dialog>: focus moves into it, Escape cancels and the page behind is inert.
 */

export type ConfirmOptions = {
  title: string;
  body?: React.ReactNode;
  confirmLabel: string;
  tone?: "danger" | "primary";
};

export function useConfirm(): [React.ReactNode, (options: ConfirmOptions) => Promise<boolean>] {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resolveRef = useRef<((value: boolean) => void) | null>(null);
  const [options, setOptions] = useState<ConfirmOptions | null>(null);

  const confirm = useCallback((next: ConfirmOptions) => {
    setOptions(next);
    // Opened after React has rendered the new content.
    requestAnimationFrame(() => dialogRef.current?.showModal());
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const close = (value: boolean) => {
    dialogRef.current?.close();
    resolveRef.current?.(value);
    resolveRef.current = null;
  };

  const element = (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        close(false);
      }}
      className="border-line bg-ink-900 text-text rounded-card m-auto w-[min(28rem,calc(100%-2rem))] border p-6 shadow-2xl backdrop:bg-black/60"
    >
      {options && (
        <>
          <h2 id="confirm-title" className="text-lg font-semibold">
            {options.title}
          </h2>
          {options.body && (
            <div className="text-text-muted mt-2 space-y-2 text-sm">{options.body}</div>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="ghost" onClick={() => close(false)} autoFocus>
              Cancel
            </Button>
            <Button
              variant={options.tone === "primary" ? "primary" : "danger"}
              onClick={() => close(true)}
            >
              {options.confirmLabel}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );

  return [element, confirm];
}
