import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { safeLocalStorage } from "~/utils/safeLocalStorage";

import { TEXT_SIZES } from "./accessibilitySettings.types";
import { ACCESSIBILITY_SETTINGS_STORAGE_KEY } from "./applyAccessibilitySettings";

import type { AccessibilitySettingKey, AccessibilitySettings } from "./accessibilitySettings.types";

type AccessibilitySettingsState = AccessibilitySettings & {
  setSetting: <Key extends AccessibilitySettingKey>(
    key: Key,
    value: AccessibilitySettings[Key],
  ) => void;
  reset: () => void;
};

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  textSize: TEXT_SIZES.DEFAULT,
  highContrast: false,
  underlineLinks: false,
  reduceMotion: null,
  dyslexiaFont: false,
  grayscale: false,
};

// shortcut: kept in this browser's storage (works before sign-in too), not on the account; move to
// user settings if the choice must follow the learner across devices.
export const useAccessibilitySettingsStore = create<AccessibilitySettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_ACCESSIBILITY_SETTINGS,
      setSetting: (key, value) => set({ [key]: value }),
      reset: () => set(DEFAULT_ACCESSIBILITY_SETTINGS),
    }),
    {
      name: ACCESSIBILITY_SETTINGS_STORAGE_KEY,
      storage: createJSONStorage(() => safeLocalStorage),
    },
  ),
);
