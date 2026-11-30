export const TEXT_SIZES = {
  SMALL: "small",
  DEFAULT: "default",
  LARGE: "large",
  LARGER: "larger",
  LARGEST: "largest",
} as const;

export type TextSize = (typeof TEXT_SIZES)[keyof typeof TEXT_SIZES];

export type AccessibilitySettings = {
  textSize: TextSize;
  highContrast: boolean;
  underlineLinks: boolean;
  // null follows the system "reduce motion" preference until the learner chooses.
  reduceMotion: boolean | null;
  dyslexiaFont: boolean;
  grayscale: boolean;
};

export type AccessibilitySettingKey = keyof AccessibilitySettings;

export type AccessibilitySwitchKey = Exclude<AccessibilitySettingKey, "textSize">;
