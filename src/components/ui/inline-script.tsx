"use client";

/**
 * A script that runs while the browser parses the server-rendered HTML. On the client it
 * renders as inert text, so React neither runs it again nor warns about it. See "How to
 * prevent flash before hydration" in the Next.js docs.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
