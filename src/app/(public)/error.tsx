"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";

/** Friendly retry message for unexpected failures on public pages (SRS 13.1). */
export default function PublicError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Server errors arrive as Error with a digest matching the server log; client throws may be anything.
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <Container className="flex flex-1 items-center py-20">
      <EmptyState
        className="w-full"
        title="Something went wrong"
        description={
          <>
            We couldn&rsquo;t load this page. Please try again in a moment.
            {digest && (
              <span className="text-text-subtle mt-2 block font-mono text-xs">
                Reference: {digest}
              </span>
            )}
          </>
        }
        action={
          <>
            <Button onClick={retry}>Try again</Button>
            <ButtonLink href="/" variant="secondary">
              Back to home
            </ButtonLink>
          </>
        }
      />
    </Container>
  );
}
