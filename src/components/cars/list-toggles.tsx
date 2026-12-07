"use client";

import { COMPARE_MAX } from "@/config/constants";
import { track } from "@/lib/analytics";
import { addToList, removeFromList, useList } from "@/lib/browser-lists";
import { cn } from "@/lib/cn";
import { toast } from "@/components/ui/toaster";
import { buttonClasses } from "@/components/ui/button";

/**
 * Add to comparison (FR-COMP-001, 002, 005) and favourites (FR-FAV-001) from cards and
 * detail pages. Both lists live in this browser only (BR-012).
 */

type CarRef = { id: string; slug: string; title: string };
type Variant = "icon" | "button";

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-5"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.8}
    >
      <path
        strokeLinejoin="round"
        d="M12 20.5s-7.5-4.4-9.3-9.2C1.5 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.6 3.5 4.4 6.8-1.8 4.8-9.3 9.2-9.3 9.2Z"
      />
    </svg>
  );
}

function CompareIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {active ? (
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      ) : (
        <>
          <path d="M8 4v16M16 4v16" />
          <path d="M4 8h8M12 16h8" />
        </>
      )}
    </svg>
  );
}

const iconButton =
  "grid size-10 place-items-center rounded-full border backdrop-blur transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric-400";

export function CompareToggle({ car, variant = "button" }: { car: CarRef; variant?: Variant }) {
  const list = useList("compare");
  const active = list?.includes(car.slug) ?? false;

  function onClick() {
    if (active) {
      removeFromList("compare", car.slug);
      track("remove_from_compare", { carId: car.id });
      toast({ message: `Removed ${car.title} from comparison` });
      return;
    }
    const result = addToList("compare", car.slug);
    if (result === "full") {
      toast({
        tone: "warning",
        message: `You can compare up to ${COMPARE_MAX} cars. Remove one to add another.`,
        action: { label: "View comparison", href: "/compare" },
      });
    } else if (result === "unavailable") {
      toast({ tone: "warning", message: "Your browser is blocking saved lists on this site." });
    } else {
      track("add_to_compare", { carId: car.id });
      toast({
        message: `Added ${car.title} to comparison`,
        action: { label: "Compare now", href: "/compare" },
      });
    }
  }

  const label = active ? `Remove ${car.title} from comparison` : `Add ${car.title} to comparison`;
  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        aria-label={label}
        title={active ? "Remove from comparison" : "Add to comparison"}
        className={cn(
          iconButton,
          active
            ? "border-electric-400 bg-electric-500 text-ink-950"
            : "border-line bg-ink-950/70 text-text hover:border-electric-400/70",
        )}
      >
        <CompareIcon active={active} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={buttonClasses("secondary", "md", "w-full")}
    >
      <CompareIcon active={active} />
      {/* Named by its visible text (WCAG 2.5.3); aria-pressed carries the state. */}
      {active ? "In comparison" : "Compare"}
      <span className="sr-only"> {car.title}</span>
    </button>
  );
}

export function FavouriteToggle({ car, variant = "button" }: { car: CarRef; variant?: Variant }) {
  const list = useList("favourites");
  const active = list?.includes(car.slug) ?? false;

  function onClick() {
    if (active) {
      removeFromList("favourites", car.slug);
      track("remove_favourite", { carId: car.id });
      toast({ message: `Removed ${car.title} from favourites` });
      return;
    }
    const result = addToList("favourites", car.slug);
    if (result === "full") {
      toast({
        tone: "warning",
        message: "Your favourites list is full. Remove one to save another.",
        action: { label: "View favourites", href: "/favourites" },
      });
    } else if (result === "unavailable") {
      toast({ tone: "warning", message: "Your browser is blocking saved lists on this site." });
    } else {
      track("add_favourite", { carId: car.id });
      toast({
        message: `Saved ${car.title} to favourites`,
        action: { label: "View favourites", href: "/favourites" },
      });
    }
  }

  const label = active ? `Remove ${car.title} from favourites` : `Save ${car.title} to favourites`;
  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        aria-label={label}
        title={active ? "Remove from favourites" : "Save to favourites"}
        className={cn(
          iconButton,
          active
            ? "border-danger/60 bg-ink-950/80 text-danger"
            : "border-line bg-ink-950/70 text-text hover:border-electric-400/70",
        )}
      >
        <HeartIcon filled={active} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={buttonClasses("secondary", "md", "w-full")}
    >
      <span className={active ? "text-danger" : undefined}>
        <HeartIcon filled={active} />
      </span>
      {active ? "Saved" : "Save"}
      <span className="sr-only"> {car.title}</span>
    </button>
  );
}

/** Icon toggles over a card image; above the card's full-size link. */
export function CardListActions({ car }: { car: CarRef }) {
  return (
    <div className="absolute top-3 right-3 z-10 flex gap-2">
      <FavouriteToggle car={car} variant="icon" />
      <CompareToggle car={car} variant="icon" />
    </div>
  );
}
