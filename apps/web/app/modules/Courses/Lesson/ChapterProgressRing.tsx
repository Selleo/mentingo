import { cn } from "~/lib/utils";

type ChapterProgressRingProps = {
  /** Share of completed lessons, 0–100. */
  percent: number;
  /** Screen reader text, e.g. the chapter status. */
  label?: string;
  className?: string;
};

const RING_SIZE = 24;
const RING_STROKE = 4;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// Chapter progress ring of the lesson outline (lesson redesign, .lh-ring--sm): a 24px track in
// the subtle background with a rounded arc in the tenant's Primary for the completed share.
export const ChapterProgressRing = ({ percent, label, className }: ChapterProgressRingProps) => {
  const clampedPercent = Math.min(Math.max(percent, 0), 100);
  const arcLength = (clampedPercent / 100) * RING_CIRCUMFERENCE;

  return (
    <span className={cn("grid size-6 shrink-0 place-items-center", className)}>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
        className="size-6 -rotate-90"
        data-progress={clampedPercent}
      >
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_STROKE}
          className="stroke-mds-bg-subtle"
        />
        {clampedPercent > 0 && (
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${RING_CIRCUMFERENCE}`}
            className="stroke-primary"
          />
        )}
      </svg>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
};
