import { Link } from "@remix-run/react";
import { ArrowRight } from "lucide-react";

import { Progress } from "~/components/ui/progress";
import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

export type KpiStripItem = {
  key: string;
  label: string;
  value: ReactNode;
  /** Smaller muted text right after the value, e.g. "/ 77" or "%". */
  unit?: ReactNode;
  caption?: ReactNode;
  /** 0–100; draws a thin bar under the value. `null` draws an empty bar. */
  rate?: number | null;
  /** Tints the one cell that needs attention. */
  isHighlighted?: boolean;
  link?: { to: string; label: string };
  testId?: string;
};

type KpiStripProps = {
  items: KpiStripItem[];
  ariaLabel: string;
  valueTestId?: string;
  className?: string;
};

/** Key figures of a page in one bordered card, split into equal cells. */
export function KpiStrip({ items, ariaLabel, valueTestId, className }: KpiStripProps) {
  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        // Gaps over the border colour draw the dividers, also when the cells wrap.
        "grid grid-cols-1 gap-px overflow-hidden rounded-mds-card border border-mds-border bg-mds-border sm:grid-cols-2",
        { "xl:grid-cols-3": items.length === 3, "xl:grid-cols-4": items.length !== 3 },
        className,
      )}
    >
      {items.map(({ key, label, value, unit, caption, rate, isHighlighted, link, testId }) => (
        <article
          key={key}
          data-testid={testId}
          // A lone last cell fills its row, so no gap shows through.
          className={cn(
            "flex flex-col gap-mds-8 p-mds-24 sm:last:odd:col-span-2 xl:last:odd:col-span-1",
            {
              "bg-primary-100": isHighlighted,
              "bg-mds-bg-surface": !isHighlighted,
            },
          )}
        >
          <p className="body-sm text-mds-text-secondary">{label}</p>
          <p className="flex items-baseline gap-mds-4 font-mds-display text-mds-h4 font-semibold text-mds-text">
            <span data-testid={valueTestId}>{value}</span>
            {unit && <span className="text-base text-mds-text-muted">{unit}</span>}
          </p>
          {rate !== undefined && (
            <Progress
              value={rate ?? 0}
              aria-hidden
              className="h-1 bg-mds-bg-subtle"
              indicatorClassName="bg-primary-700"
            />
          )}
          {caption && <p className="details mt-auto text-mds-text-muted">{caption}</p>}
          {link && (
            <Link
              to={link.to}
              className="details-md inline-flex w-fit items-center gap-mds-4 text-primary-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
            >
              {link.label}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </article>
      ))}
    </section>
  );
}
