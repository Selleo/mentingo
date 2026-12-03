import { MotionConfig } from "motion/react";
import { match } from "ts-pattern";

import { useAccessibilitySettingsStore } from "./accessibilitySettings.store";

import type { ReactNode } from "react";

// The CSS rules for reduced motion cannot reach JavaScript animations, so tell `motion` directly.
// "user" follows the system preference until the user chooses.
export function AccessibilityMotionConfig({ children }: { children: ReactNode }) {
  const reduceMotion = useAccessibilitySettingsStore((state) => state.reduceMotion);

  const reducedMotion = match(reduceMotion)
    .with(true, () => "always" as const)
    .with(false, () => "never" as const)
    .with(null, () => "user" as const)
    .exhaustive();

  return <MotionConfig reducedMotion={reducedMotion}>{children}</MotionConfig>;
}
