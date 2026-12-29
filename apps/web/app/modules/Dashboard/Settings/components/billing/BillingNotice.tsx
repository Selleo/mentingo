import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";

import { BILLING_NOTICE_TONES } from "./billing.constants";

import type { BillingNoticeTone } from "./billing.types";
import type { ReactNode } from "react";

type BillingNoticeProps = {
  tone: BillingNoticeTone;
  title: string;
  description: string;
  children?: ReactNode;
  testId?: string;
};

export function BillingNotice({ tone, title, description, children, testId }: BillingNoticeProps) {
  const { icon: NoticeIcon, className } = match(tone)
    .with(BILLING_NOTICE_TONES.INFO, () => ({
      icon: Info,
      className: "border-primary-200 bg-primary-50",
    }))
    .with(BILLING_NOTICE_TONES.SUCCESS, () => ({
      icon: CircleCheck,
      className: "border-success-200 bg-success-50",
    }))
    .with(BILLING_NOTICE_TONES.WARNING, () => ({
      icon: TriangleAlert,
      className: "border-warning-200 bg-warning-50",
    }))
    .exhaustive();

  return (
    <div
      role="status"
      className={cn(
        "flex gap-mds-12 rounded-mds-field border p-mds-16 text-neutral-900",
        className,
      )}
      data-testid={testId}
    >
      <NoticeIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-mds-4">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs leading-5">{description}</p>
        {children && <div className="mt-mds-8 flex flex-wrap gap-mds-12">{children}</div>}
      </div>
    </div>
  );
}
