import { cn } from "~/lib/utils";

import { CreatorAskButton } from "./CreatorAskButton";
import { REVEAL_ON_HOVER } from "./creatorReveal";
import { useCreatorItemMenu } from "./useCreatorItemMenu";

import type { LiveCreatorItem } from "./liveCreator.types";

/** The AI icon of an element without a label. A labelled element opens its menu from the label. */
export function CreatorItemControls({
  id,
  label,
  kind,
  className,
}: {
  id: string;
  label: string;
  kind?: LiveCreatorItem["kind"];
  className?: string;
}) {
  const { isMarked } = useCreatorItemMenu(id);
  if (isMarked) return null;
  return (
    <CreatorAskButton
      id={id}
      label={label}
      kind={kind}
      className={cn("size-7", REVEAL_ON_HOVER, className)}
    />
  );
}
