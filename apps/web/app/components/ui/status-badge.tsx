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
  };

export const StatusBadge = ({
  variant,
  icon: BadgeIcon,
  className,
  children,
  ...props
}: StatusBadgeProps) => (
  <span className={cn(statusBadgeVariants({ variant }), className)} {...props}>
    {BadgeIcon && <BadgeIcon aria-hidden className="size-3 shrink-0" strokeWidth={2.5} />}
    {children}
  </span>
);
