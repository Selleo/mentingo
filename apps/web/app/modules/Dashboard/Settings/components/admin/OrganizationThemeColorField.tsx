import { CircleAlert, CircleCheck, RotateCcw } from "lucide-react";
import { HexColorInput } from "react-colorful";
import { useTranslation } from "react-i18next";

import { ColorPickerField } from "~/components/ColorPickerField";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { MIN_TEXT_CONTRAST } from "~/modules/Theme/theme.constants";

type OrganizationThemeColorFieldProps = {
  label: string;
  description: string;
  color: string;
  inputId: string;
  inputTestId: string;
  onChange: (color: string) => void;
  contrastRatio?: number;
  automaticColor?: {
    isAutomatic: boolean;
    resetTestId: string;
    onResetToAutomatic: () => void;
  };
};

export const OrganizationThemeColorField = ({
  label,
  description,
  color,
  inputId,
  inputTestId,
  onChange,
  contrastRatio,
  automaticColor,
}: OrganizationThemeColorFieldProps) => {
  const { t } = useTranslation();

  const isReadable = contrastRatio === undefined || contrastRatio >= MIN_TEXT_CONTRAST;

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-mds-12 py-mds-12">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t("organizationTheme.pickColor", { label })}
            className="size-10 shrink-0 rounded-mds-field-sm border border-mds-border shadow-sm transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ backgroundColor: color }}
          />
        </PopoverTrigger>
        <PopoverContent side="bottom" align="center" sideOffset={8} className="w-auto p-3">
          <ColorPickerField color={color} onChange={onChange} />
        </PopoverContent>
      </Popover>
      <div className="flex min-w-0 flex-col gap-mds-4">
        <div className="flex flex-wrap items-center gap-mds-8">
          <Label htmlFor={inputId} className="text-sm font-semibold text-mds-text">
            {label}
          </Label>
          {automaticColor?.isAutomatic && (
            <span className="rounded-mds-pill bg-mds-bg-subtle px-2 py-0.5 text-xs text-mds-text-secondary">
              {t("organizationTheme.automatic")}
            </span>
          )}
          {automaticColor && !automaticColor.isAutomatic && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="gap-1 px-2"
              data-testid={automaticColor.resetTestId}
              onClick={automaticColor.onResetToAutomatic}
            >
              <RotateCcw className="size-3" aria-hidden />
              {t("organizationTheme.resetToAutomatic")}
            </Button>
          )}
          {contrastRatio !== undefined && (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      "inline-flex cursor-help items-center gap-1 rounded-mds-pill px-2 py-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      {
                        "bg-success-50 text-success-700": isReadable,
                        "bg-error-50 text-error-700": !isReadable,
                      },
                    )}
                  >
                    {isReadable && <CircleCheck className="size-3.5" aria-hidden />}
                    {!isReadable && <CircleAlert className="size-3.5" aria-hidden />}
                    {contrastRatio.toFixed(1)}:1
                  </button>
                </TooltipTrigger>
                <TooltipContent variant="black">
                  {isReadable
                    ? t("organizationTheme.contrastTooltip.passes", { minimum: MIN_TEXT_CONTRAST })
                    : t("organizationTheme.contrastTooltip.fails", { minimum: MIN_TEXT_CONTRAST })}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        <span className={cn("text-xs text-mds-text-muted", { "text-error-700": !isReadable })}>
          {isReadable
            ? description
            : t("organizationTheme.lowContrast", { minimum: MIN_TEXT_CONTRAST })}
        </span>
      </div>
      <div className="relative w-28 shrink-0">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-mds-text-muted">
          #
        </span>
        <HexColorInput
          id={inputId}
          color={color}
          onChange={onChange}
          data-testid={inputTestId}
          className="h-9 w-full rounded-mds-field-sm border border-mds-border bg-mds-bg-field pl-6 pr-2 text-sm text-mds-text hover:border-mds-border-strong focus-visible:border-mds-focus-ring focus-visible:outline-none"
        />
      </div>
    </div>
  );
};
