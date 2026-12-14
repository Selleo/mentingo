import { Check, Lock, X } from "lucide-react";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";

import type { ProgressBadgeKey } from "~/components/Badges/ProgressBadge";

type LessonProgressCircleProps = {
  progress: ProgressBadgeKey;
  /** `md` (28px) heads a lesson row in the chapter list; `sm` (16px) sits next to a legend label. */
  size?: "sm" | "md";
  className?: string;
};

// Lesson status as a circle in the course's chapter list and its legend: filled with a check when
// completed, half filled while in progress or awaiting review, empty when not started, grey with a
// lock when blocked. Decorative: the row or legend carries the status as text.
export const LessonProgressCircle = ({
  progress,
  size = "md",
  className,
}: LessonProgressCircleProps) => {
  const iconClassName = cn(size === "md" ? "size-mds-icon-sm" : "size-2.5");

  const variant = match(progress)
    .with("completed", () => ({
      circle: "border-primary-700 bg-primary-700 text-mds-text-inverse",
      content: <Check aria-hidden strokeWidth={3} className={iconClassName} />,
    }))
    .with("inProgress", "awaitingReview", () => ({
      circle: "border-primary-700 bg-mds-bg-surface",
      content: <span aria-hidden className="absolute inset-y-0 left-0 w-1/2 bg-primary-700" />,
    }))
    .with("blocked", () => ({
      circle: "border-mds-bg-subtle bg-mds-bg-subtle text-mds-text-muted",
      content: <Lock aria-hidden className={iconClassName} />,
    }))
    .with("failed", () => ({
      circle: "border-mds-error bg-mds-error text-mds-text-inverse",
      content: <X aria-hidden strokeWidth={3} className={iconClassName} />,
    }))
    .with("notStarted", () => ({
      circle: "border-mds-border-strong bg-mds-bg-surface",
      content: null,
    }))
    .exhaustive();

  return (
    <span
      aria-hidden
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full border",
        size === "md" ? "size-7" : "size-4",
        variant.circle,
        className,
      )}
    >
      {variant.content}
    </span>
  );
};
