import type { CarStatus } from "@/config/constants";
import { Badge } from "@/components/ui/badge";

const TONE = {
  Available: "success",
  Reserved: "warning",
  Sold: "danger",
  Draft: "neutral",
  Archived: "neutral",
} as const;

/** Accurate status badge on cards and detail pages (FR-CAT-009). */
export function StatusBadge({ status, className }: { status: CarStatus; className?: string }) {
  return (
    <Badge tone={TONE[status]} className={className}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {status}
    </Badge>
  );
}
