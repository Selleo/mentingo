import { CaseSensitive, Contrast, Droplet, Link, Loader, X } from "lucide-react";
import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";

import { Button } from "~/components/ui/button";
import { PopoverClose } from "~/components/ui/popover";
import { SheetClose, SheetDescription, SheetTitle } from "~/components/ui/sheet";
import { Switch } from "~/components/ui/switch";

import { ACCESSIBILITY_PANEL_HANDLES } from "../../../e2e/data/accessibility/handles";

import {
  DEFAULT_ACCESSIBILITY_SETTINGS,
  useAccessibilitySettingsStore,
} from "./accessibilitySettings.store";
import { TextSizeSetting } from "./TextSizeSetting";

import type { AccessibilitySwitchKey } from "./accessibilitySettings.types";
import type { LucideIcon } from "lucide-react";

const SWITCH_OPTIONS: { key: AccessibilitySwitchKey; icon: LucideIcon }[] = [
  { key: "highContrast", icon: Contrast },
  { key: "underlineLinks", icon: Link },
  { key: "reduceMotion", icon: Loader },
  { key: "dyslexiaFont", icon: CaseSensitive },
  { key: "grayscale", icon: Droplet },
];

const systemPrefersReducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Desktop: a popover beside the avatar menu that labels itself through these ids. Mobile menu: a
// bottom sheet (Radix Dialog) that labels itself through its own Title and Description.
type AccessibilityPanelProps =
  | { variant: "popover"; titleId: string; descriptionId: string }
  | { variant: "sheet" };

export function AccessibilityPanel(props: AccessibilityPanelProps) {
  const { t } = useTranslation();
  const optionIdPrefix = useId();
  const firstSwitchRef = useRef<HTMLButtonElement>(null);
  const settings = useAccessibilitySettingsStore(
    useShallow(({ setSetting: _setSetting, reset: _reset, ...values }) => values),
  );
  const setSetting = useAccessibilitySettingsStore((state) => state.setSetting);
  const reset = useAccessibilitySettingsStore((state) => state.reset);

  const isChanged =
    settings.textSize !== DEFAULT_ACCESSIBILITY_SETTINGS.textSize ||
    SWITCH_OPTIONS.some(({ key }) => settings[key] !== DEFAULT_ACCESSIBILITY_SETTINGS[key]);

  const isChecked = (key: AccessibilitySwitchKey) =>
    key === "reduceMotion"
      ? (settings.reduceMotion ?? systemPrefersReducedMotion())
      : settings[key] === true;

  const isSheet = props.variant === "sheet";
  const CloseButton = isSheet ? SheetClose : PopoverClose;
  // No id key at all in the sheet: an explicit undefined would override the id Radix gives via asChild.
  const titleIdProps = isSheet ? {} : { id: props.titleId };
  const descriptionIdProps = isSheet ? {} : { id: props.descriptionId };
  const heading = (
    <h2 {...titleIdProps} className="h6 min-w-0 flex-1 text-foreground">
      {t("accessibilitySettings.title")}
    </h2>
  );
  const description = (
    <p {...descriptionIdProps} className="body-sm px-5 pb-1 pt-4 text-muted-foreground">
      {t("accessibilitySettings.description")}
    </p>
  );

  const handleReset = () => {
    reset();
    // The reset button unmounts once everything is back to default; keep focus inside the panel.
    firstSwitchRef.current?.focus();
  };

  return (
    <>
      <div className="flex items-center gap-2 border-b border-border py-3 pl-5 pr-3">
        {isSheet ? (
          <SheetTitle asChild className="font-bold">
            {heading}
          </SheetTitle>
        ) : (
          heading
        )}
        <CloseButton asChild>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-md"
            aria-label={t("accessibilitySettings.close")}
            data-testid={ACCESSIBILITY_PANEL_HANDLES.CLOSE}
          >
            <X className="size-5" aria-hidden />
          </Button>
        </CloseButton>
      </div>
      {isSheet ? <SheetDescription asChild>{description}</SheetDescription> : description}
      <ul className="px-5 pb-3 pt-2">
        <li>
          <TextSizeSetting />
        </li>
        {SWITCH_OPTIONS.map(({ key, icon: Icon }, index) => {
          const switchId = `${optionIdPrefix}-${key}`;

          return (
            <li key={key} className="flex min-h-12 items-center gap-3 py-1">
              <Icon className="size-5 shrink-0 text-foreground" aria-hidden />
              <label htmlFor={switchId} className="body-base min-w-0 flex-1 text-foreground">
                {t(`accessibilitySettings.options.${key}`)}
              </label>
              <Switch
                id={switchId}
                ref={index === 0 ? firstSwitchRef : undefined}
                checked={isChecked(key)}
                onCheckedChange={(checked) => setSetting(key, checked)}
                data-testid={ACCESSIBILITY_PANEL_HANDLES.setting(key)}
                // Figma's switches are flat; drop the shared thumb shadow here only.
                className="[&>span]:shadow-none"
              />
            </li>
          );
        })}
      </ul>
      {isChanged && (
        <div className="flex justify-end border-t border-border px-3 py-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            data-testid={ACCESSIBILITY_PANEL_HANDLES.RESET}
          >
            {t("accessibilitySettings.reset")}
          </Button>
        </div>
      )}
    </>
  );
}
