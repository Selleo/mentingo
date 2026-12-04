import { PersonStanding } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  navigationItemClassName,
  navigationItemIconClassName,
} from "~/components/Navigation/navigationStyles";
import { Sheet, SheetContent, SheetTrigger } from "~/components/ui/sheet";

import { ACCESSIBILITY_PANEL_HANDLES } from "../../../e2e/data/accessibility/handles";

import { AccessibilityPanel } from "./AccessibilityPanel";

type AccessibilitySettingsSheetItemProps = {
  className?: string;
};

// The mobile menu fills the screen, so there is no room beside it: use a bottom sheet.
export function AccessibilitySettingsSheetItem({ className }: AccessibilitySettingsSheetItemProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <li className={className}>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            data-testid={ACCESSIBILITY_PANEL_HANDLES.MOBILE_TRIGGER}
            className={navigationItemClassName()}
          >
            <PersonStanding className={navigationItemIconClassName()} aria-hidden />
            <span>{t("accessibilitySettings.navigationLabel")}</span>
          </button>
        </SheetTrigger>
        <SheetContent
          side="bottom"
          hideCloseButton
          data-testid={ACCESSIBILITY_PANEL_HANDLES.PANEL}
          className="max-h-[85dvh] overflow-y-auto rounded-t-lg p-0"
        >
          <AccessibilityPanel variant="sheet" />
        </SheetContent>
      </Sheet>
    </li>
  );
}
