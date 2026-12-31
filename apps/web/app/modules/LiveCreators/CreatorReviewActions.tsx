import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";

import { useCreatorView } from "./creatorViewContext";

/** Steps through the changes on the page. */
export function CreatorReviewActions() {
  const { t } = useTranslation();
  const { changes, currentId, focusItem } = useCreatorView();
  const index = changes.findIndex(({ id }) => id === currentId);
  const move = (offset: number) => {
    const start = index < 0 && offset < 0 ? 0 : index;
    focusItem(changes[(start + offset + changes.length) % changes.length].id);
  };
  const summary =
    index < 0
      ? t("liveCreator.bar.count", { count: changes.length })
      : t("liveCreator.bar.position", { current: index + 1, total: changes.length });
  const iconButton = "size-8 shrink-0 text-mds-text-body";
  return (
    <div className="flex min-w-0 items-center" data-testid="live-creator-review-actions">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={iconButton}
        aria-label={t("liveCreator.bar.previous")}
        title={t("liveCreator.bar.previous")}
        onClick={() => move(-1)}
      >
        <ChevronLeft aria-hidden className="size-4" />
      </Button>
      <span className="truncate text-sm font-medium tabular-nums text-mds-text">{summary}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={iconButton}
        aria-label={t("liveCreator.bar.next")}
        title={t("liveCreator.bar.next")}
        onClick={() => move(1)}
      >
        <ChevronRight aria-hidden className="size-4" />
      </Button>
    </div>
  );
}
