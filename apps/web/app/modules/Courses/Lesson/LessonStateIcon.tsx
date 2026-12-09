import { Check, Lock } from "lucide-react";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";

import { LESSON_OUTLINE_STATES, type LessonOutlineState } from "./types";

type LessonStateIconProps = {
  state: LessonOutlineState;
  /** sm: 16px (legend), md: 24px (chapters and lessons). */
  size?: "sm" | "md";
  /** Screen reader text, e.g. the exact lesson status. Without it the icon is decorative. */
  label?: string;
  className?: string;
  "data-testid"?: string;
};

// Lesson outline state circle (lesson redesign, .lh-lstate): done is filled with the tenant's
// Primary and a check, current has a Primary ring and a half fill, to do is an empty
// circle, locked is dashed with a lock.
export const LessonStateIcon = ({
  state,
  size = "md",
  label,
  className,
  "data-testid": testId,
}: LessonStateIconProps) => {
  const stateClassName = match(state)
    .with(LESSON_OUTLINE_STATES.DONE, () => "border border-primary bg-primary text-contrast")
    .with(
      LESSON_OUTLINE_STATES.CURRENT,
      () =>
        "border-2 border-primary bg-[linear-gradient(90deg,var(--primary)_50%,var(--mds-color-bg-surface)_50%)]",
    )
    .with(LESSON_OUTLINE_STATES.TODO, () => "border border-mds-border-strong bg-mds-bg-surface")
    .with(
      LESSON_OUTLINE_STATES.LOCKED,
      () => "border border-dashed border-mds-border bg-mds-bg-subtle text-mds-text-subtle",
    )
    .exhaustive();

  return (
    <span
      data-testid={testId}
      className={cn(
        "grid shrink-0 place-items-center rounded-full",
        { "size-4": size === "sm", "size-6": size === "md" },
        stateClassName,
        className,
      )}
    >
      {state === LESSON_OUTLINE_STATES.DONE && (
        <Check aria-hidden="true" className="size-3" strokeWidth={2} />
      )}
      {state === LESSON_OUTLINE_STATES.LOCKED && (
        <Lock aria-hidden="true" className="size-3" strokeWidth={2} />
      )}
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
};
