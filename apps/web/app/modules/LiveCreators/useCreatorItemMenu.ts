import { useCreatorView } from "./creatorViewContext";
import { useLiveCreator } from "./liveCreatorContext";
import { useCreatorItemStatus } from "./useCreatorItem";

/** Everything the author can do with one element, so an element needs only one AI control. */
export function useCreatorItemMenu(id: string) {
  const session = useLiveCreator();
  const { changes, requestChange } = useCreatorView();
  const getStatus = useCreatorItemStatus();
  const change = changes.find((item) => item.id === id);
  const status = change && getStatus(change);
  // In an automation made from scratch everything is new, so saying it on each step is noise.
  const isAllNew =
    session?.snapshot.domain === "automations" &&
    changes.every((item) => getStatus(item) === "new");
  return {
    /** Whether the element carries a label, which then opens the menu. */
    isMarked: Boolean(status) && !isAllNew,
    item: session?.snapshot.items.find((entry) => entry.id === id),
    rationale: change?.rationale,
    sources: change?.sourceRefs ?? [],
    ask: (label: string, text: string) => requestChange({ id, label }, text),
  };
}
