"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { UPLOAD_LIMITS } from "@/config/constants";
import { adminFetch } from "../api-client";
import type { ConfirmOptions } from "../confirm-dialog";
import { thumbnailUrl } from "./thumbnail";

/**
 * Vehicle images (FR-ADM-006, BR-016): upload straight to Cloudinary with a server-issued
 * signature, reorder, choose the primary image, edit alt text and remove. Changes are kept
 * here until the listing is saved; the server then checks every new image with Cloudinary.
 */

export type EditorImage = {
  publicId: string;
  url: string;
  alt: string;
  isPrimary: boolean;
};

type Upload = { key: string; name: string; progress: number; error?: string };

export type Signature = {
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
  uploadUrl: string;
  maxBytes: number;
};

const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_MB = UPLOAD_LIMITS.maxBytes / (1024 * 1024);

export function uploadFile(
  file: File,
  sig: Signature,
  onProgress: (fraction: number) => void,
): Promise<{ public_id: string; secure_url: string }> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("api_key", sig.apiKey);
    body.append("timestamp", String(sig.timestamp));
    body.append("signature", sig.signature);
    body.append("folder", sig.folder);
    body.append("allowed_formats", sig.allowedFormats);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sig.uploadUrl);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const json = JSON.parse(xhr.responseText || "{}") as {
        public_id?: string;
        secure_url?: string;
        error?: { message?: string };
      };
      if (xhr.status >= 200 && xhr.status < 300 && json.public_id && json.secure_url) {
        resolve({ public_id: json.public_id, secure_url: json.secure_url });
      } else {
        reject(new Error(json.error?.message ?? "The upload failed"));
      }
    };
    xhr.onerror = () => reject(new Error("The upload failed. Check your connection."));
    xhr.send(body);
  });
}

export function ImageManager({
  images,
  setImages,
  uploadsEnabled,
  title,
  error,
  confirm,
  onBusyChange,
}: {
  images: EditorImage[];
  setImages: React.Dispatch<React.SetStateAction<EditorImage[]>>;
  uploadsEnabled: boolean;
  title: string;
  error?: string;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  onBusyChange: (busy: boolean) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const full = images.length >= UPLOAD_LIMITS.maxImagesPerCar;

  const patchUpload = (key: string, patch: Partial<Upload>) =>
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...patch } : u)));

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setNotice(null);
    const room =
      UPLOAD_LIMITS.maxImagesPerCar - images.length - uploads.filter((u) => !u.error).length;
    const chosen = [...files];
    const problems: string[] = [];
    const accepted = chosen.filter((file) => {
      if (!ACCEPT.includes(file.type)) problems.push(`${file.name}: use JPEG, PNG, WebP or AVIF`);
      else if (file.size > UPLOAD_LIMITS.maxBytes)
        problems.push(`${file.name}: larger than ${MAX_MB} MB`);
      else return true;
      return false;
    });
    if (accepted.length > room) {
      problems.push(
        `A listing can have at most ${UPLOAD_LIMITS.maxImagesPerCar} images; ${accepted.length - Math.max(room, 0)} not added.`,
      );
      accepted.splice(Math.max(room, 0));
    }
    if (problems.length) setNotice(problems.join(" "));
    if (inputRef.current) inputRef.current.value = "";
    if (!accepted.length) return;

    const sig = await adminFetch<Signature>("/api/admin/uploads/signature", { method: "POST" });
    if (!sig.ok) {
      setNotice(sig.message);
      return;
    }

    onBusyChange(true);
    const batch = accepted.map((file) => ({ file, key: crypto.randomUUID() }));
    setUploads((list) => [
      ...list,
      ...batch.map(({ file, key }) => ({ key, name: file.name, progress: 0 })),
    ]);
    await Promise.all(
      batch.map(async ({ file, key }) => {
        try {
          const result = await uploadFile(file, sig.data, (p) => patchUpload(key, { progress: p }));
          setImages((list) => [
            ...list,
            {
              publicId: result.public_id,
              url: result.secure_url,
              alt: "",
              isPrimary: list.length === 0,
            },
          ]);
          setUploads((list) => list.filter((u) => u.key !== key));
        } catch (e) {
          patchUpload(key, { error: (e as Error).message });
        }
      }),
    );
    onBusyChange(false);
  }

  const move = (index: number, by: number) =>
    setImages((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + by, 0, item!);
      return next;
    });

  const setPrimary = (publicId: string) =>
    setImages((list) => list.map((i) => ({ ...i, isPrimary: i.publicId === publicId })));

  const setAlt = (publicId: string, alt: string) =>
    setImages((list) => list.map((i) => (i.publicId === publicId ? { ...i, alt } : i)));

  async function remove(image: EditorImage) {
    const ok = await confirm({
      title: "Remove this image?",
      body: <p>It is deleted from image storage when you save the listing.</p>,
      confirmLabel: "Remove image",
    });
    if (!ok) return;
    setImages((list) => {
      const next = list.filter((i) => i.publicId !== image.publicId);
      if (image.isPrimary && next.length) next[0] = { ...next[0]!, isPrimary: true };
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}

      {images.length === 0 && uploads.length === 0 && (
        <p className="text-text-subtle text-sm">
          No images yet. At least one is needed to publish.
        </p>
      )}

      {images.length > 0 && (
        <ol className="grid gap-4 sm:grid-cols-2">
          {images.map((image, index) => (
            <li
              key={image.publicId}
              className={
                image.isPrimary
                  ? "border-electric-500/60 bg-ink-950 rounded-xl border p-3"
                  : "border-line bg-ink-950 rounded-xl border p-3"
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
              <img
                src={thumbnailUrl(image.url)}
                alt=""
                className="bg-ink-800 aspect-[4/3] w-full rounded-lg object-cover"
              />
              <div className="mt-3 space-y-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="primaryImage"
                    checked={image.isPrimary}
                    onChange={() => setPrimary(image.publicId)}
                    className="accent-electric-500 size-4"
                  />
                  {image.isPrimary ? "Primary image" : "Make primary"}
                </label>
                <div className="space-y-1">
                  <label htmlFor={`alt-${image.publicId}`} className="text-xs font-medium">
                    Alt text (image {index + 1})
                  </label>
                  <input
                    id={`alt-${image.publicId}`}
                    value={image.alt}
                    maxLength={150}
                    placeholder={title || "Describe the image"}
                    onChange={(e) => setAlt(image.publicId, e.target.value)}
                    className="bg-ink-900 border-line focus:border-electric-400 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={`Move image ${index + 1} earlier`}
                  >
                    ←
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={index === images.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Move image ${index + 1} later`}
                  >
                    →
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger ml-auto"
                    onClick={() => remove(image)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {uploads.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {uploads.map((u) => (
            <li key={u.key} className="border-line rounded-lg border px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">{u.name}</span>
                {u.error ? (
                  <button
                    type="button"
                    className="text-text-subtle hover:text-text text-xs"
                    onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}
                  >
                    Dismiss
                  </button>
                ) : (
                  <span className="text-text-subtle tabular-nums">
                    {Math.round(u.progress * 100)}%
                  </span>
                )}
              </div>
              {u.error ? (
                <p className="text-danger mt-1 text-xs">{u.error}</p>
              ) : (
                <div className="bg-ink-800 mt-2 h-1 overflow-hidden rounded-full">
                  <div
                    className="bg-electric-500 h-full"
                    style={{ width: `${u.progress * 100}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {notice && (
        <p role="status" className="text-warning text-sm">
          {notice}
        </p>
      )}

      {uploadsEnabled ? (
        <div>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPT.join(",")}
            multiple
            className="sr-only"
            onChange={(e) => onFiles(e.target.files)}
            disabled={full}
          />
          <label
            htmlFor={inputId}
            aria-disabled={full || undefined}
            className="border-line hover:border-electric-400/60 flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center text-sm transition-colors aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            <span className="font-medium">Add images</span>
            <span className="text-text-subtle text-xs">
              JPEG, PNG, WebP or AVIF, up to {MAX_MB} MB each · {images.length}/
              {UPLOAD_LIMITS.maxImagesPerCar}
            </span>
          </label>
        </div>
      ) : (
        <p className="text-text-subtle border-line rounded-xl border border-dashed px-4 py-4 text-sm">
          Image uploads are not set up. Add the Cloudinary settings to the server environment to
          upload images.
        </p>
      )}
    </div>
  );
}
