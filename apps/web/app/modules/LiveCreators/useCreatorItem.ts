import { useReducedMotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";

import { useCreatorView } from "./creatorViewContext";
import { useLiveCreator } from "./liveCreatorContext";

import type { LiveCreatorItem } from "./liveCreator.types";

export type CreatorItemStatus = "new" | "changed" | "removed";

const HIGHLIGHT_DURATION = 1600;

export function useCreatorItemStatus() {
  const { changes, isNew } = useCreatorView();
  return (item: LiveCreatorItem): CreatorItemStatus | undefined => {
    if (!changes.some(({ id }) => id === item.id)) return undefined;
    if (item.operation === "delete") return "removed";
    return isNew(item) ? "new" : "changed";
  };
}

/**
 * Connects one element of the draft to the AI session: whether it changed, whether AI is writing it
 * now, and scrolling to it when the author asks for it or follows AI.
 */
export function useCreatorItem<Target extends HTMLElement>(id?: string) {
  const session = useLiveCreator();
  const { focus, clearFocus, following } = useCreatorView();
  const getStatus = useCreatorItemStatus();
  const ref = useRef<Target>(null);
  const behavior = useReducedMotionConfig() ? "auto" : "smooth";
  const [highlighted, setHighlighted] = useState(false);
  const item = session?.snapshot.items.find((entry) => entry.id === id);
  const activeId = session?.snapshot.activeField?.itemId ?? session?.activeItemId;
  const active = Boolean(id && session?.snapshot.status === "generating" && activeId === id);
  const requested = id !== undefined && focus?.id === id ? focus.nonce : undefined;

  useEffect(() => {
    if (!active || !following) return;
    ref.current?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior });
  }, [active, following, behavior]);

  useEffect(() => {
    if (requested === undefined) return;
    ref.current?.scrollIntoView?.({ block: "center", inline: "center", behavior });
    setHighlighted(true);
    const timer = window.setTimeout(() => {
      setHighlighted(false);
      clearFocus();
    }, HIGHLIGHT_DURATION);
    return () => window.clearTimeout(timer);
  }, [requested, behavior, clearFocus]);

  return {
    ref,
    item,
    active,
    highlighted,
    status: item && getStatus(item),
  };
}

/** Ring while AI writes an element or the author jumps to it. */
export const creatorItemClassName = ({
  active,
  highlighted,
}: {
  active: boolean;
  highlighted: boolean;
}) =>
  cn({
    "border-primary-500 opacity-100 ring-2 ring-primary-300 transition-shadow duration-mds-element":
      active || highlighted,
  });
