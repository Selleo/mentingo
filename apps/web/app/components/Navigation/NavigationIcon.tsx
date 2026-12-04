import {
  BookOpen,
  FileText,
  Info,
  LayoutGrid,
  LogOut,
  MessageCircleQuestion,
  Newspaper,
  Search,
  SlidersHorizontal,
} from "lucide-react";

import { Icon } from "~/components/Icon";

import type { LucideIcon } from "lucide-react";
import type { IconName } from "~/types/shared";

/**
 * Sidebar icons share one 2px stroke. These app icons are filled or drawn with a thinner
 * stroke, so the sidebar shows their lucide counterparts; every other name already is a
 * 2px-stroke icon and renders through the shared Icon.
 */
const SIDEBAR_ICON_OVERRIDES: Partial<Record<IconName, LucideIcon>> = {
  Dashboard: LayoutGrid,
  Course: BookOpen,
  News: Newspaper,
  Articles: FileText,
  Quiz: MessageCircleQuestion,
  Settings: SlidersHorizontal,
  Logout: LogOut,
  Info,
  Search,
};

export const NAVIGATION_ICON_STROKE_WIDTH = 2;

type NavigationIconProps = {
  name: IconName;
  className?: string;
  /** A dot on the icon's top-right corner, like the one on the top bar avatar. */
  showBadge?: boolean;
};

export function NavigationIcon({ name, className, showBadge = false }: NavigationIconProps) {
  const OverrideIcon = SIDEBAR_ICON_OVERRIDES[name];

  const icon = OverrideIcon ? (
    <OverrideIcon
      aria-hidden="true"
      strokeWidth={NAVIGATION_ICON_STROKE_WIDTH}
      className={className}
    />
  ) : (
    <Icon name={name} aria-hidden="true" className={className} />
  );

  if (!showBadge) return icon;

  return (
    <span className="relative shrink-0">
      {icon}
      <span
        aria-hidden="true"
        className="absolute -right-1.5 -top-1 size-3 rounded-full border-2 border-mds-bg-surface bg-error-500"
      />
    </span>
  );
}
