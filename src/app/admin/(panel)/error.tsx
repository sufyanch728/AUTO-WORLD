"use client";

import { Button } from "@/components/ui/button";

/**
 * Error boundary for the admin panel (SRS 13.1): keeps the navigation usable and shows
 * the reference that matches the server log entry.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <div role="alert" className="border-line bg-ink-900 rounded-card max-w-xl border p-6">
      <h1 className="text-lg font-semibold">This page couldn&rsquo;t load</h1>
      <p className="text-text-muted mt-2 text-sm">
        Your changes elsewhere are not affected. Try again, or come back in a moment.
      </p>
      {digest && <p className="text-text-subtle mt-2 font-mono text-xs">Reference: {digest}</p>}
      <Button className="mt-4" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
