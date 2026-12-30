import { cva } from "class-variance-authority";

import { cn } from "~/lib/utils";

import type { VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

// Mentingo design system status badge: a small pill with an icon and a short uppercase All Round
// Gothic label, e.g. "Assigned" or "Completed" on a course card and "Free" on a course chapter.
// Brand-coloured variants follow the tenant's primary palette.
export const statusBadgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-x-mds-4 rounded-mds-pill px-mds-8 py-mds-4 font-mds-display text-xs font-semibold uppercase leading-none tracking-[0.08em]",
  {
    variants: {
      variant: {
        /** Something the learner has to do, e.g. an assigned course. */
        accent: "bg-mds-accent text-black",
        /** On a photo or a dark surface, e.g. a completed course on its card image. */
        surface: "bg-white text-primary-800",
        /** Free content. */
        success: "bg-success-600 text-white",
        /** Brand information, e.g. a chapter anyone can preview. */
        brand: "bg-primary-700 text-white",
        /** State of a table row or list item: tinted, readable next to other text. */
        progress: "bg-primary-100 text-primary-700",
        positive: "bg-success-50 text-success-800",
        warning: "bg-warning-50 text-warning-800",
        danger: "bg-error-50 text-error-700",
        neutral: "bg-mds-bg-subtle text-mds-text-body",
      },
    },
    defaultVariants: {
      variant: "accent",
    },
  },
);

type StatusBadgeProps = ComponentPropsWithoutRef<"span"> &
  VariantProps<typeof statusBadgeVariants> & {
    icon?: LucideIcon;
    /** Shows a dot in the text colour instead of an icon, as in table status columns. */
    hasDot?: boolean;
  };

export const StatusBadge = ({
  variant,
  icon: BadgeIcon,
  hasDot = false,
  className,
  children,
  ...props
}: StatusBadgeProps) => (
  <span className={cn(statusBadgeVariants({ variant }), className)} {...props}>
    {hasDot && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />}
    {BadgeIcon && <BadgeIcon aria-hidden className="size-3 shrink-0" strokeWidth={2.5} />}
    {children}
  </span>
);
