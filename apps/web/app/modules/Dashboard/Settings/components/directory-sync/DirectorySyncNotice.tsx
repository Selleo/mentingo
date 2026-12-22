import { AlertTriangle, Info } from "lucide-react";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

const NOTICE_TONES = {
  INFO: "info",
  WARNING: "warning",
  ERROR: "error",
} as const;

type NoticeTone = (typeof NOTICE_TONES)[keyof typeof NOTICE_TONES];

type DirectorySyncNoticeProps = {
  tone: NoticeTone;
  title: string;
  children?: ReactNode;
  testId?: string;
};

export function DirectorySyncNotice({ tone, title, children, testId }: DirectorySyncNoticeProps) {
  const NoticeIcon = tone === NOTICE_TONES.INFO ? Info : AlertTriangle;

  return (
    <div
      className={cn(
        "flex gap-mds-12 rounded-mds-field border p-mds-16",
        match(tone)
          .with(NOTICE_TONES.INFO, () => "border-primary-200 bg-primary-50 text-neutral-900")
          .with(NOTICE_TONES.WARNING, () => "border-warning-200 bg-warning-50 text-neutral-900")
          .with(NOTICE_TONES.ERROR, () => "border-error-200 bg-error-50 text-error-900")
          .exhaustive(),
      )}
      data-testid={testId}
    >
      <NoticeIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-mds-4 text-xs leading-5">
        <p className="text-sm font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

export { NOTICE_TONES as DIRECTORY_SYNC_NOTICE_TONES };
