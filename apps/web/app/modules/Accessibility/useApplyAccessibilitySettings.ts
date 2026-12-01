import { useEffect } from "react";

import { useAccessibilitySettingsStore } from "./accessibilitySettings.store";
import { applyAccessibilitySettings } from "./applyAccessibilitySettings";

// The pre-paint script covers the first load; this keeps <html> in sync with later changes.
export function useApplyAccessibilitySettings() {
  useEffect(() => {
    applyAccessibilitySettings(document.documentElement, useAccessibilitySettingsStore.getState());

    return useAccessibilitySettingsStore.subscribe((settings) =>
      applyAccessibilitySettings(document.documentElement, settings),
    );
  }, []);
}
