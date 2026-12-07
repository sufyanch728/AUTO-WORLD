"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { UPLOAD_LIMITS } from "@/config/constants";
import { adminFetch } from "../api-client";
import { uploadFile, type Signature } from "../cars/image-manager";
import { thumbnailUrl } from "../cars/thumbnail";
import type { ConfirmOptions } from "../confirm-dialog";

/**
 * One optional image setting (logo, hero image): signed Cloudinary upload, alt text and
 * removal with confirmation (FR-SET-001, 006, FR-ADM-009). Saved with the settings form.
 */

export type SettingsImage = {
  publicId: string;
  url: string;
  width?: number;
  height?: number;
  alt: string;
} | null;

const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export function ImageField({
  label,
  value,
  onChange,
  uploadsEnabled,
  confirm,
  error,
  hint,
}: {
  label: string;
  value: SettingsImage;
  onChange: (value: SettingsImage) => void;
  uploadsEnabled: boolean;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    setProblem(null);
    if (!ACCEPT.includes(file.type)) return setProblem("Use a JPEG, PNG, WebP or AVIF image.");
    if (file.size > UPLOAD_LIMITS.maxBytes)
      return setProblem("The image must be 10 MB or smaller.");
    const sig = await adminFetch<Signature>("/api/admin/uploads/signature", { method: "POST" });
    if (!sig.ok) return setProblem(sig.message);
    setProgress(0);
    try {
      const result = await uploadFile(file, sig.data, setProgress);
      onChange({ publicId: result.public_id, url: result.secure_url, alt: value?.alt ?? "" });
    } catch (e) {
      setProblem((e as Error).message);
    }
    setProgress(null);
  }

  async function remove() {
    const ok = await confirm({
      title: `Remove the ${label.toLowerCase()}?`,
      body: <p>The site falls back to its default until you add another. Save to apply.</p>,
      confirmLabel: "Remove",
    });
    if (ok) onChange(null);
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {hint && <p className="text-text-subtle text-xs">{hint}</p>}
      {value ? (
        <div className="border-line bg-ink-950 flex flex-wrap items-start gap-4 rounded-xl border p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
          <img
            src={thumbnailUrl(value.url)}
            alt=""
            className="bg-ink-800 h-20 w-32 rounded-lg object-contain"
          />
          <div className="min-w-48 flex-1 space-y-1">
            <label htmlFor={`${id}-alt`} className="text-xs font-medium">
              Alt text
            </label>
            <input
              id={`${id}-alt`}
              value={value.alt}
              maxLength={150}
              onChange={(e) => onChange({ ...value, alt: e.target.value })}
              className="bg-ink-900 border-line focus:border-electric-400 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
            />
          </div>
          <Button size="sm" variant="ghost" className="text-danger" onClick={remove}>
            Remove
          </Button>
        </div>
      ) : (
        <p className="text-text-subtle text-sm">None. The default is used.</p>
      )}
      {uploadsEnabled ? (
        <>
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept={ACCEPT.join(",")}
            className="sr-only"
            onChange={(e) => onFile(e.target.files?.[0])}
            disabled={progress !== null}
          />
          <label
            htmlFor={id}
            aria-disabled={progress !== null || undefined}
            className="border-line hover:border-electric-400/60 inline-flex cursor-pointer items-center rounded-full border px-4 py-2 text-sm aria-disabled:pointer-events-none aria-disabled:opacity-60"
          >
            {progress !== null
              ? `Uploading… ${Math.round(progress * 100)}%`
              : value
                ? "Replace image"
                : "Upload image"}
          </label>
        </>
      ) : (
        <p className="text-text-subtle text-xs">
          Image uploads are not set up (Cloudinary settings missing).
        </p>
      )}
      {(problem || error) && (
        <p role="alert" className="text-danger text-sm">
          {problem ?? error}
        </p>
      )}
    </div>
  );
}
