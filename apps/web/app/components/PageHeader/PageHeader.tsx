import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

type PageHeaderProps = {
  title: ReactNode;
  /** One short muted sentence under the title saying what the page is for. */
  description?: ReactNode;
  /** Page-level actions, such as a create button, aligned to the far right of the title. */
  actions?: ReactNode;
  className?: string;
  testId?: string;
  headingTestId?: string;
};

export function PageHeader({
  title,
  description,
  actions,
  className,
  testId,
  headingTestId,
}: PageHeaderProps) {
  return (
    <header
      data-testid={testId}
      className={cn("flex flex-wrap items-center justify-between gap-mds-16", className)}
    >
      <div className="min-w-0 flex-1 basis-80">
        <h1 data-testid={headingTestId} className="h4 break-words text-mds-text">
          {title}
        </h1>
        {description && (
          <p className="body-sm mt-mds-4 max-w-3xl text-mds-text-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-mds-8">{actions}</div>}
    </header>
  );
}
