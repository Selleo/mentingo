import { Minus, Plus, Type } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";

import { ACCESSIBILITY_PANEL_HANDLES } from "../../../e2e/data/accessibility/handles";

import { useAccessibilitySettingsStore } from "./accessibilitySettings.store";
import { TEXT_SIZES } from "./accessibilitySettings.types";

import type { TextSize } from "./accessibilitySettings.types";

// Ordered smallest to largest; percentages match the root font sizes for data-a11y-text-size in index.css.
const TEXT_SIZE_STEPS: { size: TextSize; percentage: number }[] = [
  { size: TEXT_SIZES.SMALL, percentage: 90 },
  { size: TEXT_SIZES.DEFAULT, percentage: 100 },
  { size: TEXT_SIZES.LARGE, percentage: 110 },
  { size: TEXT_SIZES.LARGER, percentage: 120 },
  { size: TEXT_SIZES.LARGEST, percentage: 130 },
];

const DEFAULT_STEP_INDEX = TEXT_SIZE_STEPS.findIndex((step) => step.size === TEXT_SIZES.DEFAULT);

const findStepIndex = (size: TextSize) => {
  const stepIndex = TEXT_SIZE_STEPS.findIndex((step) => step.size === size);

  return stepIndex === -1 ? DEFAULT_STEP_INDEX : stepIndex;
};

export function TextSizeSetting() {
  const { t } = useTranslation();
  const labelId = useId();
  const textSize = useAccessibilitySettingsStore((state) => state.textSize);
  const setSetting = useAccessibilitySettingsStore((state) => state.setSetting);

  const currentStepIndex = findStepIndex(textSize);
  const isSmallest = currentStepIndex === 0;
  const isLargest = currentStepIndex === TEXT_SIZE_STEPS.length - 1;

  const moveToStep = (stepIndex: number) => {
    const step = TEXT_SIZE_STEPS[stepIndex];

    if (step) setSetting("textSize", step.size);
  };

  // aria-disabled instead of disabled: a disabled button drops keyboard focus out of the panel.
  return (
    <div role="group" aria-labelledby={labelId} className="flex min-h-12 items-center gap-3 py-1">
      <Type className="size-5 shrink-0 text-foreground" aria-hidden />
      <span id={labelId} className="body-base min-w-0 flex-1 text-foreground">
        {t("accessibilitySettings.options.textSize")}
      </span>
      <Button
        variant="outline"
        size="icon"
        className="size-8 shrink-0 rounded-md aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        aria-label={t("accessibilitySettings.textSize.decrease")}
        aria-disabled={isSmallest}
        onClick={() => !isSmallest && moveToStep(currentStepIndex - 1)}
        data-testid={ACCESSIBILITY_PANEL_HANDLES.TEXT_SIZE_DECREASE}
      >
        <Minus className="size-4" aria-hidden />
      </Button>
      <output
        aria-live="polite"
        className="w-12 shrink-0 text-center text-foreground body-sm-md"
        data-testid={ACCESSIBILITY_PANEL_HANDLES.TEXT_SIZE_VALUE}
      >
        {`${TEXT_SIZE_STEPS[currentStepIndex]?.percentage ?? 100}%`}
      </output>
      <Button
        variant="outline"
        size="icon"
        className="size-8 shrink-0 rounded-md aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        aria-label={t("accessibilitySettings.textSize.increase")}
        aria-disabled={isLargest}
        onClick={() => !isLargest && moveToStep(currentStepIndex + 1)}
        data-testid={ACCESSIBILITY_PANEL_HANDLES.TEXT_SIZE_INCREASE}
      >
        <Plus className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
