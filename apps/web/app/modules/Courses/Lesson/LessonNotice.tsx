import { cn } from "~/lib/utils";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const ICON_TONES = {
  info: "bg-primary-100 text-primary-700",
  warning: "bg-warning-100 text-warning-800",
  error: "bg-error-100 text-error-700",
} as const;

type LessonNoticeProps = {
  tone: keyof typeof ICON_TONES;
  icon: LucideIcon;
  title: string;
  description?: string;
  actions?: ReactNode;
  testId?: string;
  /** Keeps the choice in view while the author reads the lesson. */
  isSticky?: boolean;
};

/** Tells the author that the lesson needs a decision before editing can go on. */
export function LessonNotice({
  tone,
  icon: NoticeIcon,
  title,
  description,
  actions,
  testId,
  isSticky = false,
}: LessonNoticeProps) {
  return (
    <div
      role="alert"
      data-testid={testId}
      className={cn(
        "mb-mds-8 flex min-w-0 flex-col gap-mds-8 rounded-mds-card border p-mds-16 border-mds-border bg-mds-bg-surface shadow-sm",
        isSticky &&
          "z-20 shadow-md md:sticky md:top-[calc(var(--top-bar-height)+var(--mds-space-8))]",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-mds-16 gap-y-mds-12">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-mds-12">
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full",
              ICON_TONES[tone],
            )}
          >
            <NoticeIcon aria-hidden className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <p className="text-mds-body font-semibold text-mds-text">{title}</p>
            {description && (
              <p className="text-mds-body-sm text-mds-text-secondary">{description}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-mds-8">{actions}</div>}
      </div>
    </div>
  );
}
