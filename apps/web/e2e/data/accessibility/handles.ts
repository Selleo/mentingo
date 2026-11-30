import type { AccessibilitySwitchKey } from "~/modules/Accessibility/accessibilitySettings.types";

export const ACCESSIBILITY_PANEL_HANDLES = {
  DESKTOP_TRIGGER: "accessibility-panel-desktop-trigger",
  MOBILE_TRIGGER: "accessibility-panel-mobile-trigger",
  PANEL: "accessibility-panel",
  CLOSE: "accessibility-panel-close",
  RESET: "accessibility-panel-reset",
  TEXT_SIZE_DECREASE: "accessibility-text-size-decrease",
  TEXT_SIZE_INCREASE: "accessibility-text-size-increase",
  TEXT_SIZE_VALUE: "accessibility-text-size-value",
  setting: (key: AccessibilitySwitchKey) => `accessibility-setting-${key}`,
} as const;
