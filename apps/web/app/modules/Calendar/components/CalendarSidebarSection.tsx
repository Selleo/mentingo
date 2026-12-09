import type { ReactNode } from "react";

export const CALENDAR_SIDEBAR_ROW_CLASS_NAME =
  "flex min-w-0 items-center gap-mds-12 rounded-mds-control px-mds-8 py-mds-8 transition-colors hover:bg-mds-bg-subtle";

type CalendarSidebarSectionProps = {
  title: string;
  action?: ReactNode;
  testId?: string;
  children: ReactNode;
};

export function CalendarSidebarSection({
  title,
  action,
  testId,
  children,
}: CalendarSidebarSectionProps) {
  return (
    <section className="flex flex-col gap-mds-4" aria-label={title} data-testid={testId}>
      <div className="flex min-h-8 items-center justify-between gap-mds-8 px-mds-8">
        <h2 className="font-mds-display text-mds-body font-semibold text-mds-text">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
