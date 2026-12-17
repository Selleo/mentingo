/** Collapsible transcript section with a chevron header, used for live work and plans. */
import { ChevronRight } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { cn } from "~/lib/utils";

type Props = {
  title: string;
  icon?: ReactNode;
  detail?: ReactNode;
  summary?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
  testId?: string;
  tone?: "neutral" | "success" | "danger";
  progress?: ReactNode;
};

/** Follows `defaultOpen` until the author toggles it, so running work can auto-collapse when done. */
export const AuthoringCollapsibleSection = ({
  title,
  icon,
  detail,
  summary,
  defaultOpen = false,
  children,
  className,
  testId,
  tone = "neutral",
  progress,
}: Props) => {
  const contentId = useId();
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? defaultOpen;

  return (
    <section aria-label={title} className={cn("w-full", className)} data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        onClick={() => setUserOpen(!open)}
        className={cn(
          "flex min-h-10 w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-3 py-2 text-left text-xs text-mds-text-muted hover:bg-neutral-100",
          detail && "bg-mds-bg-subtle",
          tone === "danger" && "bg-error-50",
        )}
      >
        <ChevronRight
          className={cn(
            "order-last size-4 shrink-0 transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
          aria-hidden="true"
        />
        {icon && (
          <span className="flex shrink-0 items-center" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={cn("font-semibold text-mds-text", detail && "sr-only")}>{title}</span>
        {detail && (
          <span className="min-w-0 flex-1 break-words text-sm font-medium text-mds-text">
            {detail}
          </span>
        )}
        {summary && (
          <span
            className={cn(
              "ml-auto max-w-full tabular-nums",
              tone === "success" && "font-medium text-success-700",
              tone === "danger" && "font-medium text-error-700",
            )}
          >
            {summary}
          </span>
        )}
      </button>
      {progress && <div className="pt-1">{progress}</div>}
      {open && (
        <div id={contentId} className="ml-3 border-l border-mds-border pl-4 pt-2">
          {children}
        </div>
      )}
    </section>
  );
};
