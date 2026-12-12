"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { VIDEO_UPLOAD_LIMITS } from "@/config/constants";
import { adminFetch } from "../api-client";
import { uploadFile, type Signature } from "../cars/image-manager";
import type { ConfirmOptions } from "../confirm-dialog";

/**
 * Hero background video (FR-HOME-003): upload an MP4 or WebM from this computer, or paste
 * an https link to one. Saved with the settings form; the value is the video's address.
 */

const ACCEPT = ["video/mp4", "video/webm"];
const MAX_MB = VIDEO_UPLOAD_LIMITS.maxBytes / (1024 * 1024);

export function VideoField({
  label,
  value,
  onChange,
  uploadsEnabled,
  confirm,
  error,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  uploadsEnabled: boolean;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [showLink, setShowLink] = useState(false);

  async function onFile(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    setProblem(null);
    if (!ACCEPT.includes(file.type)) return setProblem("Use an MP4 or WebM video.");
    if (file.size > VIDEO_UPLOAD_LIMITS.maxBytes) {
      return setProblem(`The video must be ${MAX_MB} MB or smaller.`);
    }
    const sig = await adminFetch<Signature>("/api/admin/uploads/signature?kind=video", {
      method: "POST",
    });
    if (!sig.ok) return setProblem(sig.message);
    setProgress(0);
    try {
      const result = await uploadFile(file, sig.data, setProgress);
      onChange(result.secure_url);
      setShowLink(false);
    } catch (e) {
      setProblem((e as Error).message);
    }
    setProgress(null);
  }

  async function remove() {
    const ok = await confirm({
      title: `Remove the ${label.toLowerCase()}?`,
      body: <p>The background image is shown on its own until you add another. Save to apply.</p>,
      confirmLabel: "Remove",
    });
    if (ok) onChange("");
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {hint && <p className="text-text-subtle text-xs">{hint}</p>}

      {value ? (
        <div className="border-line bg-ink-950 flex flex-wrap items-start gap-4 rounded-xl border p-3">
          <video
            key={value}
            src={value}
            muted
            loop
            playsInline
            controls
            preload="metadata"
            aria-label={`${label} preview`}
            className="bg-ink-800 h-20 w-32 rounded-lg object-cover"
          />
          <p className="text-text-subtle min-w-48 flex-1 self-center text-xs break-all">{value}</p>
          <Button size="sm" variant="ghost" className="text-danger" onClick={remove}>
            Remove
          </Button>
        </div>
      ) : (
        <p className="text-text-subtle text-sm">None. Only the background image is shown.</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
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
                  ? "Replace video"
                  : "Upload video"}
            </label>
          </>
        ) : (
          <p className="text-text-subtle text-xs">
            Video uploads are not set up (Cloudinary settings missing). You can paste a link.
          </p>
        )}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={showLink}
          aria-controls={`${id}-link`}
          onClick={() => setShowLink((v) => !v)}
        >
          {showLink ? "Hide link" : "Or paste a link"}
        </Button>
      </div>

      {(showLink || (!uploadsEnabled && !value)) && (
        <div id={`${id}-link`} className="space-y-1">
          <label htmlFor={`${id}-url`} className="text-xs font-medium">
            Video link
          </label>
          <input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            placeholder="https://…/video.mp4"
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
            className="bg-ink-900 border-line focus:border-electric-400 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
          />
        </div>
      )}

      <p className="text-text-subtle text-xs">
        MP4 or WebM, up to {MAX_MB} MB. Short, silent clips work best: the video plays muted on a
        loop.
      </p>

      {(problem || error) && (
        <p role="alert" className="text-danger text-sm">
          {problem ?? error}
        </p>
      )}
    </div>
  );
}
