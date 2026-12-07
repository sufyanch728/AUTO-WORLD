"use client";

import "./globals.css";

/**
 * Last-resort error page, used when the root layout itself fails (SRS 13.1). It replaces
 * the root layout, so it renders its own html and body and depends on nothing that could
 * have caused the failure.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <title>Something went wrong</title>
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-text-muted max-w-md">
          The site couldn&rsquo;t load. Please try again in a moment.
        </p>
        {digest && <p className="text-text-subtle font-mono text-xs">Reference: {digest}</p>}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={retry}
            className="bg-electric-500 text-ink-950 rounded-full px-5 py-2.5 font-medium"
          >
            Try again
          </button>
          {/* A full page load, since client navigation may be what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="border-line rounded-full border px-5 py-2.5 font-medium">
            Back to home
          </a>
        </div>
      </body>
    </html>
  );
}
