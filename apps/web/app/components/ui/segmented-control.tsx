import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

// Mentingo design system segmented control: a white bar as high as a large button (46px) with a
// row of options filling it, e.g. switching the courses page between catalogue and table. Options
// keep the same 14px semibold text in every state, so the bar does not change width; the selected
// one is tinted with the tenant colour. Labels and counts never wrap; when the options do not fit,
// the bar scrolls sideways.

export const segmentedControlClassName =
  "inline-flex h-mds-button-height-big max-w-full items-stretch gap-mds-4 overflow-x-auto rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-4";

export const getSegmentedControlItemClassName = (isSelected: boolean) =>
  cn(
    "flex shrink-0 items-center justify-center gap-mds-8 whitespace-nowrap rounded-mds-field-sm px-mds-12 text-[length:var(--mds-text-body-sm-size)] font-semibold leading-none transition-colors duration-mds-control [&_svg]:size-mds-icon-sm [&_svg]:shrink-0",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
    isSelected && "bg-primary-100 text-primary-700 [&_[data-segment-count]]:bg-mds-bg-surface",
    !isSelected && "text-mds-text-muted hover:bg-mds-bg-page hover:text-neutral-950",
  );

type SegmentedControlCountProps = {
  children: ReactNode;
  className?: string;
};

/** Number next to an option label, e.g. how many items the view holds. White on the selected option. */
export const SegmentedControlCount = ({ children, className }: SegmentedControlCountProps) => (
  <span
    data-segment-count
    className={cn(
      "min-w-5 shrink-0 whitespace-nowrap rounded-mds-pill bg-mds-bg-subtle px-1.5 text-center text-xs font-semibold leading-5 text-mds-text-body",
      className,
    )}
  >
    {children}
  </span>
);
