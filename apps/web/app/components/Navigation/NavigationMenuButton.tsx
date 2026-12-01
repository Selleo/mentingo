import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

import { NavigationIcon } from "./NavigationIcon";
import { navigationItemClassName, navigationItemIconClassName } from "./navigationStyles";

import type { IconName } from "~/types/shared";

type NavigationMenuButtonProps = {
  item: {
    iconName: IconName;
    label: string;
  };
  onClick: () => void;
  wrapperClassName?: string;
  className?: string;
  labelClassName?: string;
  hideLabel?: boolean;
  showTooltip?: boolean;
};

export function NavigationMenuButton({
  item,
  onClick,
  wrapperClassName,
  className,
  labelClassName,
  hideLabel = false,
  showTooltip = false,
}: NavigationMenuButtonProps) {
  return (
    <li key={item.label} className={wrapperClassName}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onClick}
            className={cn(navigationItemClassName({}), className)}
          >
            <NavigationIcon name={item.iconName} className={navigationItemIconClassName()} />
            <span
              className={cn("capitalize", labelClassName, {
                "sr-only": hideLabel,
              })}
            >
              {item.label}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          className={cn("bg-neutral-950 capitalize text-white", {
            hidden: !showTooltip,
          })}
        >
          {item.label}
        </TooltipContent>
      </Tooltip>
    </li>
  );
}
