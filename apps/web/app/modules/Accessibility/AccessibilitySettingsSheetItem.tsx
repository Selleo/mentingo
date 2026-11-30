import { PersonStanding } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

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
            className="flex w-full items-center gap-x-3 rounded-lg border border-transparent bg-white px-4 py-3.5 text-neutral-900 hover:border-primary-200 body-sm-md"
          >
            <PersonStanding className="size-6" aria-hidden />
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
