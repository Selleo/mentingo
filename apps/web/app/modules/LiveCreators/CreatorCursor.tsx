import { MousePointer2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { useLiveCreator } from "./liveCreatorContext";

export function CreatorCursor({
  itemId,
  field,
  fieldPath,
  className,
}: {
  itemId?: string;
  field?: string;
  fieldPath?: string[];
  className?: string;
}) {
  const session = useLiveCreator();
  const { t } = useTranslation();
  const active = session?.snapshot.activeField;
  if (
    !itemId ||
    session?.snapshot.status !== "generating" ||
    (active?.itemId ?? session.activeItemId) !== itemId
  )
    return null;
  if (field && !active?.path.includes(field)) return null;
  if (fieldPath && !fieldPath.every((part, index) => active?.path[index] === part)) return null;
  return (
    <span
      data-testid="live-creator-cursor"
      data-creator-item={itemId}
      className={cn(
        "pointer-events-none relative ml-1 inline-flex shrink-0 items-center gap-1 align-middle text-primary-700 motion-safe:animate-in motion-safe:fade-in",
        className,
      )}
    >
      <MousePointer2
        aria-hidden="true"
        className="size-4 -rotate-12 fill-primary-600 stroke-white drop-shadow-sm"
      />
      <span className="rounded-full bg-primary-600 px-2 py-0.5 text-[10px] font-semibold leading-4 text-white shadow-sm">
        {t("liveCreator.writing")}
      </span>
    </span>
  );
}
