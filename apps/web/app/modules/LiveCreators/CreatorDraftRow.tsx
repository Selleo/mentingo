import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { CreatorChanges } from "./CreatorChanges";
import { CreatorItemBadge } from "./CreatorItemBadge";
import { CreatorItemControls } from "./CreatorItemControls";
import { creatorItemLabel, creatorItemPresentation } from "./creatorItemPresentation";
import { useCreatorView } from "./creatorViewContext";
import { useCreatorDiff } from "./useCreatorDiff";
import { creatorItemClassName, useCreatorItem } from "./useCreatorItem";

import type { LiveCreatorItem } from "./liveCreator.types";

/** A change without a card of its own, for example a removed element. */
export function CreatorDraftRow({ item, detail }: { item: LiveCreatorItem; detail?: string }) {
  const { t } = useTranslation();
  const { originals } = useCreatorView();
  const { ref, active, highlighted, status } = useCreatorItem<HTMLLIElement>(item.id);
  const { rowsExcept } = useCreatorDiff(item.id);
  const { icon: Icon, caption } = creatorItemPresentation(item);
  const savedName = originals.get(item.id)?.name;
  const label = typeof savedName === "string" ? savedName : creatorItemLabel(item, t);
  const isRemoved = status === "removed";
  return (
    <li
      ref={ref}
      data-testid={`live-creator-row-${item.id}`}
      className={cn(
        "group/ai rounded-mds-card border border-mds-border bg-mds-bg-surface px-mds-16 py-mds-12",
        { "border-dashed bg-mds-bg-page": isRemoved },
        creatorItemClassName({ active, highlighted }),
      )}
    >
      <div className="flex items-center gap-mds-12">
        <Icon aria-hidden className="size-4 shrink-0 text-mds-text-muted" />
        <div className="min-w-0 flex-1">
          <p
            className={cn("body-sm-md break-words text-mds-text", {
              "text-mds-text-muted line-through": isRemoved,
            })}
          >
            {label}
          </p>
          <p className="details text-mds-text-muted">{detail ?? t(caption)}</p>
        </div>
        <CreatorItemBadge id={item.id} label={label} />
        <CreatorItemControls id={item.id} label={label} />
      </div>
      <CreatorChanges rows={rowsExcept([])} className="mt-mds-8" />
    </li>
  );
}
