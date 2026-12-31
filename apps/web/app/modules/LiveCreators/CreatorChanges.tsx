import { useTranslation } from "react-i18next";

import { InlineTextDiff } from "~/components/InlineTextDiff/InlineTextDiff";
import { cn } from "~/lib/utils";

import type { CreatorChangeRow } from "./creatorChangeDetails";
import type { ReactNode } from "react";

/** Comparing word by word grows with the product of both lengths, so long texts are shown apart. */
const MAX_INLINE_DIFF_LENGTH = 6_000;

function ChangeValue({ before, after, detailsOnly }: CreatorChangeRow) {
  const { t } = useTranslation();
  if (detailsOnly)
    return (
      <span className="italic text-mds-text-muted">
        {t("liveCreator.reviewing.detailsChanged")}
      </span>
    );
  if ((before?.length ?? 0) + (after?.length ?? 0) > MAX_INLINE_DIFF_LENGTH)
    return (
      <>
        <InlineTextDiff before={before} className="whitespace-pre-wrap" />
        <InlineTextDiff after={after} className="whitespace-pre-wrap" />
      </>
    );
  return <InlineTextDiff before={before} after={after} className="whitespace-pre-wrap" />;
}

/** The current text of a field, or its difference when the draft edits it. */
export function CreatorDiffText({
  row,
  children,
}: {
  row?: CreatorChangeRow;
  children: ReactNode;
}) {
  if (!row || row.detailsOnly) return <>{children}</>;
  return (
    <InlineTextDiff
      as="span"
      before={row.before}
      after={row.after}
      className="[color:inherit] [font:inherit]"
    />
  );
}

/** Differences that have no place of their own on the element, such as recipients of an email. */
export function CreatorChanges({
  rows,
  className,
}: {
  rows: CreatorChangeRow[];
  className?: string;
}) {
  if (!rows.length) return null;
  return (
    <dl className={cn("space-y-mds-8", className)} data-testid="live-creator-diff">
      {rows.map((row) => (
        <div key={row.key}>
          <dt className="text-xs text-mds-text-muted">{row.label}</dt>
          <dd className="break-words text-sm leading-6 text-mds-text">
            <ChangeValue {...row} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
