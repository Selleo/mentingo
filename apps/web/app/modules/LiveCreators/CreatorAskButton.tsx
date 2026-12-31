import { CreatorAskMenu } from "./CreatorAskMenu";
import { useLiveCreator } from "./liveCreatorContext";
import { useCreatorItemMenu } from "./useCreatorItemMenu";

import type { LiveCreatorItem } from "./liveCreator.types";
import type { ReactElement } from "react";

/** Opens what AI can do with one draft element, right where it is. Shown only in an AI session. */
export function CreatorAskButton({
  id,
  label,
  kind,
  className,
  children,
}: {
  id: string;
  label: string;
  /** Needed for a saved record that is not in the draft yet. */
  kind?: LiveCreatorItem["kind"];
  className?: string;
  /** Opens the menu instead of the AI icon. */
  children?: ReactElement;
}) {
  const session = useLiveCreator();
  const { item, rationale, sources, ask } = useCreatorItemMenu(id);
  if (!session) return null;
  return (
    <CreatorAskMenu
      label={label}
      kind={kind}
      item={item}
      rationale={rationale}
      sources={sources}
      testId={`live-creator-ask-${id}`}
      className={className}
      onSend={(text) => ask(label, text)}
    >
      {children}
    </CreatorAskMenu>
  );
}
