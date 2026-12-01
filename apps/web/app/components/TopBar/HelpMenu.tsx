import { Link } from "@remix-run/react";
import { CircleHelp, Info, LifeBuoy, Sparkles } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { cn } from "~/lib/utils";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";
import {
  navigationItemClassName,
  navigationItemIconClassName,
} from "../Navigation/navigationStyles";

type HelpMenuProps = {
  isHelpdeskOpen: boolean;
  /** Opens the helpdesk; the trigger gets focus back when it closes. */
  onOpenHelpdesk: (returnFocusTarget: HTMLButtonElement | null) => void;
};

// Same look as the sidebar items; Radix marks the keyboard-highlighted item with data-highlighted.
const MENU_ITEM_CLASS_NAME = cn(
  navigationItemClassName({}),
  "cursor-pointer outline-none data-[highlighted]:bg-mds-bg-page data-[highlighted]:text-mds-text",
);
const MENU_ICON_CLASS_NAME = navigationItemIconClassName();

/** Top bar "?" menu: provider information, help and tutorials, and the assistant. */
export function HelpMenu({ isHelpdeskOpen, onOpenHelpdesk }: HelpMenuProps) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        data-testid={NAVIGATION_HANDLES.HELP_MENU_TRIGGER}
        aria-label={t("topBar.helpMenu")}
        title={t("topBar.helpMenu")}
        className="grid size-mds-control-height-sm place-items-center rounded-full text-mds-text-secondary transition-colors hover:bg-mds-bg-subtle hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] data-[state=open]:bg-mds-bg-subtle data-[state=open]:text-mds-text"
      >
        <CircleHelp className="size-mds-icon-md" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="bottom"
        sideOffset={8}
        className="flex w-64 flex-col gap-y-mds-4 rounded-2xl border-mds-border bg-mds-bg-surface p-mds-8 shadow-mds-beautiful"
        onCloseAutoFocus={(event) => {
          if (isHelpdeskOpen) event.preventDefault();
        }}
      >
        <DropdownMenuItem asChild className={MENU_ITEM_CLASS_NAME}>
          <Link
            to="/provider-information"
            data-testid={NAVIGATION_HANDLES.PROVIDER_INFORMATION_LINK}
          >
            <Info className={MENU_ICON_CLASS_NAME} strokeWidth={2} aria-hidden />
            <span>{t("navigationSideBar.providerInformation")}</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem
          className={MENU_ITEM_CLASS_NAME}
          onSelect={() => onOpenHelpdesk(triggerRef.current)}
        >
          <LifeBuoy className={MENU_ICON_CLASS_NAME} strokeWidth={2} aria-hidden />
          <span>{t("helpdesk.title")}</span>
        </DropdownMenuItem>

        <DropdownMenuItem asChild className={MENU_ITEM_CLASS_NAME}>
          <Link to="/assistant">
            <Sparkles className={MENU_ICON_CLASS_NAME} strokeWidth={2} aria-hidden />
            <span>{t("helpdesk.askAssistant")}</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
