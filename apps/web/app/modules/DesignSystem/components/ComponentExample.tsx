import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

type ComponentExampleProps = {
  label: string;
  code: string;
  description?: string;
  children: ReactNode;
  previewClassName?: string;
  className?: string;
};

// A live component preview with its name, usage note and the JSX to copy.
export const ComponentExample = ({
  label,
  code,
  description,
  children,
  previewClassName,
  className,
}: ComponentExampleProps) => (
  <li
    className={cn(
      "flex flex-col overflow-hidden rounded-mds-inner border border-mds-border bg-mds-bg-surface",
      className,
    )}
  >
    <div
      className={cn(
        "flex min-h-32 flex-wrap items-center justify-center gap-mds-16 border-b border-mds-border bg-mds-bg-surface p-mds-24",
        previewClassName,
      )}
    >
      {children}
    </div>
    <div className="flex flex-col gap-y-mds-4 p-mds-16">
      <span className="body-sm font-semibold text-mds-text">{label}</span>
      <code className="whitespace-pre-wrap break-words font-mono text-xs text-mds-text-muted">
        {code}
      </code>
      {description && <p className="body-sm mt-mds-4 text-mds-text-body">{description}</p>}
    </div>
  </li>
);
