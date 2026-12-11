import { CALENDAR_SUBSCRIPTION_COLORS } from "@repo/shared";
import { Check } from "lucide-react";

import { cn } from "~/lib/utils";

type CalendarSubscriptionColorPaletteProps = {
  selectedColor: string;
  label: string;
  onColorSelect: (color: string) => void;
  className?: string;
};

export function CalendarSubscriptionColorPalette({
  selectedColor,
  label,
  onColorSelect,
  className,
}: CalendarSubscriptionColorPaletteProps) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {CALENDAR_SUBSCRIPTION_COLORS.map((paletteColor) => {
        const isSelected = paletteColor.toLowerCase() === selectedColor.toLowerCase();

        return (
          <button
            key={paletteColor}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={paletteColor}
            onClick={() => onColorSelect(paletteColor)}
            className={cn(
              "flex size-7 items-center justify-center rounded-full text-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mds-text focus-visible:ring-offset-2",
              isSelected && "ring-2 ring-mds-text ring-offset-2",
            )}
            style={{ backgroundColor: paletteColor }}
          >
            {isSelected && <Check className="size-4" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
