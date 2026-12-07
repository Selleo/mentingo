import { cn } from "~/lib/utils";

import type { ComponentPropsWithoutRef } from "react";

// Mentingo design system tab navigation: a row of uppercase All Round Gothic labels over a thin
// grey line, e.g. switching a course page between its contents, statistics and discussion. The
// labels are 14px and sit closer together on laptops; from the large desktop breakpoint (1536px)
// up they are 16px with wider spacing. The selected tab has the
// main text colour and an underline in the tenant's primary colour that sits on the grey line;
// the others are muted and darken on hover. Labels keep the same weight in every state, so the row
// does not shift.

export const tabNavClassName =
  "flex items-end gap-mds-24 overflow-x-auto border-b border-mds-border min-[96rem]:gap-mds-32";

export const getTabNavItemClassName = (isActive: boolean) =>
  cn(
    "relative shrink-0 whitespace-nowrap py-mds-8 font-mds-display text-mds-tab font-semibold uppercase leading-[1.6] tracking-[0.1em] transition-colors duration-mds-control",
    "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-transparent after:transition-colors after:duration-mds-control",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
    isActive && "text-mds-text after:bg-primary-700",
    !isActive && "text-mds-text-muted hover:text-mds-text",
  );

type TabNavItemProps = Omit<ComponentPropsWithoutRef<"button">, "type"> & {
  isActive: boolean;
};

/** One tab of a `tabNavClassName` row. Marks the selected tab with `aria-current` and `data-state`. */
export const TabNavItem = ({ isActive, className, ...props }: TabNavItemProps) => (
  <button
    type="button"
    aria-current={isActive ? "page" : undefined}
    data-state={isActive ? "active" : "inactive"}
    className={cn(getTabNavItemClassName(isActive), className)}
    {...props}
  />
);
