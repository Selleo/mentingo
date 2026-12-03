import { useCallback, useEffect, useState } from "react";

import { cn } from "~/lib/utils";

import type { MutableRefObject } from "react";

const SCROLL_FADE_MASK_CLASS_NAME =
  "[--fade-top:0px] [mask-image:linear-gradient(to_bottom,transparent,black_var(--fade-top))]";

const SCROLLABLE_OVERFLOW_VALUES = new Set(["auto", "scroll"]);

/**
 * Fades the top edge of a scrolling list once content is scrolled behind it. The bottom edge stays
 * sharp. It is a mask, so it takes no space, and it stays off while the element does not scroll. Pass `elementRef` when the
 * component also needs the scrolling element, e.g. for infinite loading.
 */
export function useScrollFade<T extends HTMLElement = HTMLDivElement>(
  elementRef?: MutableRefObject<T | null>,
) {
  const [element, setElement] = useState<T | null>(null);
  const ref = useCallback(
    (node: T | null) => {
      if (elementRef) elementRef.current = node;
      setElement(node);
    },
    [elementRef],
  );
  const [isScrolledFromTop, setIsScrolledFromTop] = useState(false);

  const update = useCallback(() => {
    if (!element) return;

    const isScrollable = SCROLLABLE_OVERFLOW_VALUES.has(getComputedStyle(element).overflowY);
    setIsScrolledFromTop(isScrollable && element.scrollTop > 0);
  }, [element]);

  useEffect(() => {
    if (!element) return;

    const resizeObserver = new ResizeObserver(update);
    const observeChildren = () => {
      resizeObserver.disconnect();
      resizeObserver.observe(element);
      Array.from(element.children).forEach((child) => resizeObserver.observe(child));
      update();
    };
    const mutationObserver = new MutationObserver(observeChildren);

    observeChildren();
    mutationObserver.observe(element, { childList: true });
    element.addEventListener("scroll", update, { passive: true });

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, [element, update]);

  return {
    ref,
    className: cn(
      SCROLL_FADE_MASK_CLASS_NAME,
      isScrolledFromTop && "[--fade-top:theme(spacing.8)]",
    ),
  };
}
