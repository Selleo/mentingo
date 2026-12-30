import { Link } from "@remix-run/react";

import {
  getSegmentedControlItemClassName,
  SegmentedControlCount,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { cn } from "~/lib/utils";

import type { LucideIcon } from "lucide-react";

export type ViewSwitchOption<TView extends string> = {
  view: TView;
  path: string;
  label: string;
  Icon: LucideIcon;
  count?: number;
  testId?: string;
  /** Runs when the person is about to open the view, e.g. to load its data ahead. */
  onIntent?: () => void;
};

type ViewSwitchProps<TView extends string> = {
  label: string;
  active: TView;
  options: ViewSwitchOption<TView>[];
  /** Shared view-transition name that keeps the switch in place while the page content swaps. */
  transitionName: string;
  testId?: string;
  className?: string;
};

/**
 * Links between sibling pages that share one menu entry, such as users and groups. Renders nothing
 * when the person can open only one of them.
 */
export function ViewSwitch<TView extends string>({
  label,
  active,
  options,
  transitionName,
  testId,
  className,
}: ViewSwitchProps<TView>) {
  if (options.length < 2) return null;

  return (
    <nav
      aria-label={label}
      style={{ viewTransitionName: transitionName }}
      data-testid={testId}
      className={cn(segmentedControlClassName, "w-fit", className)}
    >
      {options.map(({ view, path, label: optionLabel, Icon, count, testId, onIntent }) => {
        const isActive = view === active;
        const optionClassName = getSegmentedControlItemClassName(isActive);
        const optionContent = (
          <>
            <Icon aria-hidden />
            <span className="sr-only sm:not-sr-only">{optionLabel}</span>
            {count !== undefined && <SegmentedControlCount>{count}</SegmentedControlCount>}
          </>
        );

        if (isActive) {
          return (
            <span key={view} aria-current="page" className={optionClassName} data-testid={testId}>
              {optionContent}
            </span>
          );
        }

        return (
          <Link
            key={view}
            to={path}
            viewTransition
            onMouseEnter={onIntent}
            onFocus={onIntent}
            onTouchStart={onIntent}
            className={optionClassName}
            data-testid={testId}
          >
            {optionContent}
          </Link>
        );
      })}
    </nav>
  );
}
