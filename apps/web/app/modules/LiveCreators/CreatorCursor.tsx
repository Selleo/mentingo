import { MousePointer2 } from "lucide-react";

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
      aria-hidden="true"
      className={cn(
        "pointer-events-none relative ml-1 inline-block h-4 w-3 shrink-0 align-middle text-primary-600",
        className,
      )}
    >
      {field || fieldPath ? (
        <span className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-current before:absolute before:-left-0.5 before:top-0 before:size-1.5 before:rounded-full before:bg-current" />
      ) : (
        <MousePointer2 className="absolute left-0 top-0 size-4 fill-current stroke-white drop-shadow-sm" />
      )}
    </span>
  );
}
