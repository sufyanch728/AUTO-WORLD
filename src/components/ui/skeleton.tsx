import { cn } from "@/lib/cn";

/** Loading placeholder that keeps layout dimensions (SRS 7.1). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("bg-navy-850 animate-pulse rounded-lg", className)} />;
}
