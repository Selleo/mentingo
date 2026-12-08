import { cn } from "~/lib/utils";

// Sidebar look follows the Mentingo design system side menu; the active item uses the tenant colour.
const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-mds-focus-outline";

const itemBase = cn(
  "relative flex w-full items-center gap-x-mds-12 rounded-mds-highlight px-mds-16 h-mds-40 font-mds-text text-mds-body-sm font-semibold",
  "text-mds-text-muted transition-colors duration-mds-control ease-mds-out",
  "hover:bg-mds-bg-page hover:text-mds-text",
  focusRing,
);

export const navigationItemClassName = ({
  isActive = false,
  isCompact = false,
}: {
  isActive?: boolean;
  isCompact?: boolean;
} = {}) =>
  cn(itemBase, {
    "bg-primary-100 text-primary-700 hover:bg-primary-100 hover:text-primary-700": isActive,
    "mx-auto size-mds-48 justify-center px-0": isCompact,
  });

export const navigationItemIconClassName = (isActive = false) =>
  cn("size-mds-icon-md shrink-0", { "text-primary-500": isActive });

// Section names: a static heading, or the accordion toggle of a collapsible section.
export const navigationSectionHeadingClassName = cn(
  "flex h-mds-24 w-full items-center justify-between rounded-mds-highlight px-mds-16 mt-mds-16 mb-mds-4 text-left",
  "font-mds-display text-mds-button-sm font-semibold uppercase tracking-[var(--mds-text-label-tracking)]",
  "text-mds-text-muted",
);

export const navigationSectionLabelClassName = cn(
  navigationSectionHeadingClassName,
  "transition-colors duration-mds-control ease-mds-out hover:bg-mds-bg-page hover:text-mds-text",
  focusRing,
);

export const navigationCompactDividerClassName = "mx-auto my-mds-12 h-px w-mds-32 bg-mds-border";
