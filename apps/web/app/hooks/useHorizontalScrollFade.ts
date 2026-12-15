import { useEffect, useRef, useState } from "react";

import type { CSSProperties } from "react";

const FADE_WIDTH = "2rem";

type ScrollOverflow = { isCutAtStart: boolean; isCutAtEnd: boolean };

const getMaskImage = ({ isCutAtStart, isCutAtEnd }: ScrollOverflow) => {
  if (!isCutAtStart && !isCutAtEnd) return undefined;

  const startStop = isCutAtStart ? `transparent, black ${FADE_WIDTH}` : "black";
  const endStop = isCutAtEnd ? `black calc(100% - ${FADE_WIDTH}), transparent` : "black";

  return `linear-gradient(to right, ${startStop}, ${endStop})`;
};

/**
 * For a row that scrolls sideways (tabs, segmented controls): fades the edge where content is
 * cut off, so it is clear there is more, and on mount scrolls the row (never the page) so the
 * element matching `selectedSelector` is in view. Put `ref` on the scrolling element and merge
 * `fadeStyle` into its style.
 */
export function useHorizontalScrollFade<Element extends HTMLElement>(selectedSelector?: string) {
  const ref = useRef<Element>(null);
  const [overflow, setOverflow] = useState<ScrollOverflow>({
    isCutAtStart: false,
    isCutAtEnd: false,
  });

  useEffect(() => {
    const row = ref.current;
    if (!row) return;

    const updateOverflow = () => {
      const maxScrollLeft = row.scrollWidth - row.clientWidth;
      setOverflow({
        isCutAtStart: row.scrollLeft > 1,
        isCutAtEnd: row.scrollLeft < maxScrollLeft - 1,
      });
    };

    const selectedElement = selectedSelector
      ? row.querySelector<HTMLElement>(selectedSelector)
      : null;
    // Measured against the row, as offsetLeft depends on which ancestor is positioned.
    const selectedEnd = selectedElement
      ? selectedElement.getBoundingClientRect().right -
        row.getBoundingClientRect().left +
        row.scrollLeft
      : 0;
    if (selectedEnd > row.clientWidth) {
      row.scrollLeft = selectedEnd - row.clientWidth;
    }
    updateOverflow();

    row.addEventListener("scroll", updateOverflow, { passive: true });
    const resizeObserver = new ResizeObserver(updateOverflow);
    resizeObserver.observe(row);
    // The content can change width without the row resizing, e.g. a tab appearing.
    Array.from(row.children).forEach((child) => resizeObserver.observe(child));

    return () => {
      row.removeEventListener("scroll", updateOverflow);
      resizeObserver.disconnect();
    };
  }, [selectedSelector]);

  const maskImage = getMaskImage(overflow);
  const fadeStyle: CSSProperties = { maskImage, WebkitMaskImage: maskImage };

  return { ref, fadeStyle };
}
