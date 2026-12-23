import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import {
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  Tooltip,
} from "~/components/ui/tooltip";

import type { ReactNode } from "react";

interface SettingItemProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: () => void;
  icon?: ReactNode;
  tooltip?: string;
  disabled?: boolean;
  tooltipTranslationKey?: string;
  testId?: string;
}
export function SettingItem({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  icon,
  tooltip,
  testId,
  tooltipTranslationKey = "",
  disabled = false,
}: SettingItemProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-row items-center justify-between gap-mds-24 py-mds-16">
      <div className="flex min-w-0 items-center gap-mds-12">
        {icon && (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-mds-field bg-primary-50 text-primary-700">
            {icon}
          </div>
        )}
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Label htmlFor={id} className="text-sm font-semibold text-mds-text">
              {label}
            </Label>
            {tooltip && !disabled && (
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground inline-flex size-4 items-center justify-center"
                      aria-label={tooltip}
                    >
                      <Info className="size-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    align="center"
                    className="max-w-xs whitespace-pre-line break-words rounded bg-black px-2 py-1 text-sm text-white shadow-md"
                  >
                    {tooltip}
                    <TooltipArrow className="fill-black" />
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
          <p className="text-xs text-mds-text-muted">{description}</p>
        </div>
      </div>
      {disabled ? (
        <TooltipProvider delayDuration={0}>
          <Tooltip>
            <TooltipTrigger>
              <Switch disabled checked={checked} data-testid={testId} />
            </TooltipTrigger>
            <TooltipContent
              side="top"
              align="center"
              className="max-w-xs whitespace-pre-line break-words rounded bg-black px-2 py-1 text-sm text-white shadow-md"
            >
              {tooltip ?? t(tooltipTranslationKey)}
              <TooltipArrow className="fill-black" />
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} data-testid={testId} />
      )}
    </div>
  );
}
