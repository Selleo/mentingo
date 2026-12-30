import { cn } from "~/lib/utils";

import type { HTMLAttributes, ReactNode } from "react";

type SettingsSectionProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title: ReactNode;
  description?: ReactNode;
  headerAside?: ReactNode;
  footer?: ReactNode;
  contentClassName?: string;
  /** Keeps the title above the controls, for narrow places such as a side panel. */
  isStacked?: boolean;
  children: ReactNode;
};

/**
 * Settings card laid out as a form section: title and description on the left,
 * controls on the right, and an optional footer with the section's actions.
 */
export function SettingsSection({
  title,
  description,
  headerAside,
  footer,
  className,
  contentClassName,
  isStacked = false,
  children,
  ...props
}: SettingsSectionProps) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface",
        className,
      )}
      {...props}
    >
      <div
        className={cn("grid grid-cols-1 gap-mds-16 p-mds-24", {
          "lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] lg:gap-mds-32": !isStacked,
        })}
      >
        <div className="flex flex-col gap-mds-8">
          <div className="flex items-start justify-between gap-mds-12">
            <h3 className="font-mds-display text-base font-semibold text-mds-text">{title}</h3>
            {headerAside}
          </div>
          {description && (
            <div className="text-xs leading-5 text-mds-text-muted">{description}</div>
          )}
        </div>
        <div className={cn("min-w-0", contentClassName)}>{children}</div>
      </div>
      {footer && (
        <footer className="flex flex-wrap items-center justify-end gap-mds-12 border-t border-mds-border px-mds-24 py-mds-12">
          {footer}
        </footer>
      )}
    </section>
  );
}
