import { useCallback, useRef } from "react";

/** The drawer delegates Escape to its focused popup before dismissing itself. */
export function useAuthoringPopupRef(onDismiss: () => void) {
  const cleanup = useRef<(() => void) | null>(null);
  return useCallback(
    (element: HTMLDivElement | null) => {
      cleanup.current?.();
      cleanup.current = null;
      if (!element) return;
      element.addEventListener("course-authoring-popup-escape", onDismiss);
      cleanup.current = () =>
        element.removeEventListener("course-authoring-popup-escape", onDismiss);
    },
    [onDismiss],
  );
}
