import { useEffect, useRef } from "react";

import { useCreatorView } from "./creatorViewContext";
import { useLiveCreator } from "./liveCreatorContext";

import type { LiveCreatorItem } from "./liveCreator.types";

/** The draft element to show: the one the author asked for, or the one AI writes while followed. */
export function useWantedCreatorItem() {
  const session = useLiveCreator();
  const { focus, following } = useCreatorView();
  if (!session) return undefined;
  const { items, status, activeField } = session.snapshot;
  const activeId = status === "generating" && following ? activeField?.itemId : undefined;
  const id = focus?.id ?? activeId;
  const item = items.find((entry) => entry.id === id);
  return item && { item, isRequested: Boolean(focus), key: `${item.id}:${focus?.nonce ?? ""}` };
}

/** Clears a list's filters and page when they hide the element that should be shown. */
export function useRevealCreatorItem(
  kind: LiveCreatorItem["kind"],
  rows: { id: string }[],
  clearFilters: () => void,
) {
  const wanted = useWantedCreatorItem();
  const isHidden = wanted?.item.kind === kind && !rows.some(({ id }) => id === wanted.item.id);
  const clear = useRef(clearFilters);
  clear.current = clearFilters;
  useEffect(() => {
    if (isHidden) clear.current();
  }, [isHidden, wanted?.key]);
}
