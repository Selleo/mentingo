import { LoaderCircle, Minus, PencilLine, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";

import { creatorItemLabel, creatorItemPresentation } from "./creatorItemPresentation";
import { useCreatorView } from "./creatorViewContext";
import { useLiveCreator } from "./liveCreatorContext";
import { useCreatorItemStatus } from "./useCreatorItem";

const SHORT_LIST = 6;

const FOCUS_CLASS_NAME =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";

/** What one request changed, one line each. A line leads to the element in the draft. */
export function CreatorChangeList({
  ids,
  revisitedIds,
  isLive,
}: {
  /** Leave out to list the whole draft. */
  ids?: readonly string[];
  /** Elements an earlier request had already created or changed. */
  revisitedIds?: ReadonlySet<string>;
  /** AI is still working on this request. */
  isLive: boolean;
}) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const { changes: allChanges, focusItem, currentId } = useCreatorView();
  const getStatus = useCreatorItemStatus();
  const [showsAll, setShowsAll] = useState(false);
  const changes = ids ? allChanges.filter(({ id }) => ids.includes(id)) : allChanges;
  if (!session || !changes.length) return null;
  const activeId = isLive ? session.snapshot.activeField?.itemId : undefined;
  // The element AI is writing stays in view, however long the list is.
  const shown = changes.filter(
    ({ id }, index) => showsAll || index < SHORT_LIST || id === activeId,
  );
  // The same type repeated on each line tells the author nothing.
  const hasMixedKinds = new Set(changes.map(({ kind }) => kind)).size > 1;
  return (
    <div data-testid="live-creator-change-list">
      <ul className="divide-y divide-mds-border overflow-hidden rounded-mds-field border border-mds-border">
        {shown.map((item) => {
          const isActive = item.id === activeId;
          const currentStatus = getStatus(item);
          const itemStatus =
            currentStatus === "new" && revisitedIds?.has(item.id) ? "changed" : currentStatus;
          const label = creatorItemLabel(item, t);
          const caption = t(creatorItemPresentation(item).caption);
          return (
            <li key={item.id}>
              <div
                className={cn("flex items-stretch transition-colors hover:bg-primary-50", {
                  "bg-primary-50": currentId === item.id,
                })}
              >
                <button
                  type="button"
                  aria-current={currentId === item.id || undefined}
                  onClick={() => focusItem(item.id)}
                  className={cn(
                    "flex min-h-10 min-w-0 flex-1 items-center gap-mds-8 py-mds-8 pl-mds-12 pr-mds-8 text-start text-sm leading-5 text-mds-text",
                    FOCUS_CLASS_NAME,
                    "focus-visible:-outline-offset-2",
                  )}
                >
                  <span className="grid size-4 shrink-0 place-items-center">
                    {match({ isActive, itemStatus })
                      .with({ isActive: true }, () => (
                        <LoaderCircle
                          aria-hidden
                          className="size-3.5 text-primary-700 motion-safe:animate-spin"
                        />
                      ))
                      .with({ itemStatus: "new" }, () => (
                        <Plus aria-hidden className="size-4 text-success-700" />
                      ))
                      .with({ itemStatus: "removed" }, () => (
                        <Minus aria-hidden className="size-4 text-error-700" />
                      ))
                      .otherwise(() => (
                        <PencilLine aria-hidden className="size-3.5 text-primary-700" />
                      ))}
                  </span>
                  <span className="sr-only">
                    {t(`liveCreator.status.${isActive ? "writing" : (itemStatus ?? "changed")}`)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words font-medium">{label}</span>
                    {caption !== label && (
                      <span
                        className={cn("block text-xs text-mds-text-muted", {
                          "sr-only": !hasMixedKinds,
                        })}
                      >
                        {caption}
                      </span>
                    )}
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {shown.length < changes.length && (
        <button
          type="button"
          onClick={() => setShowsAll(true)}
          className={cn(
            "mt-mds-4 h-7 rounded-full text-xs font-semibold text-primary-700 hover:underline",
            FOCUS_CLASS_NAME,
          )}
        >
          {t("liveCreator.changes.showAll", { count: changes.length })}
        </button>
      )}
    </div>
  );
}
