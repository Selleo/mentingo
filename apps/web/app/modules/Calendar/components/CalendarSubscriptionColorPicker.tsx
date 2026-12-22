import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";

import { CalendarSubscriptionColorPalette } from "./CalendarSubscriptionColorPalette";

type CalendarSubscriptionColorPickerProps = {
  color: string;
  label: string;
  onColorChange: (color: string) => void;
  onResetColor?: () => void;
  disabled?: boolean;
};

export function CalendarSubscriptionColorPicker({
  color,
  label,
  onColorChange,
  onResetColor,
  disabled = false,
}: CalendarSubscriptionColorPickerProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const selectColor = (nextColor: string) => {
    onColorChange(nextColor);
    setIsOpen(false);
  };

  const resetColor = () => {
    onResetColor?.();
    setIsOpen(false);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          className="size-5 shrink-0 rounded-full ring-1 ring-mds-border-strong ring-offset-2 transition-shadow hover:ring-mds-text-body disabled:cursor-not-allowed"
          style={{ backgroundColor: color }}
        />
      </PopoverTrigger>
      <PopoverContent
        className="z-[100] w-auto p-mds-12"
        align="center"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <CalendarSubscriptionColorPalette
          selectedColor={color}
          label={label}
          onColorSelect={selectColor}
          className="grid grid-cols-6 justify-items-center"
        />
        {onResetColor && (
          <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={resetColor}>
            {t("calendarSubscription.action.resetColor")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
