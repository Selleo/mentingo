import { RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useResetOnboarding } from "~/api/mutations/useResetOnboarding";
import { Button } from "~/components/ui/button";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";

import { SettingsSection } from "./SettingsSection";

export function ResetOnboarding() {
  const { t } = useTranslation();
  const { mutate: resetOnboarding, isPending: isResetting } = useResetOnboarding();

  return (
    <SettingsSection
      id="reset-onboarding"
      title={t("settings.account.introduction.title")}
      description={t("settings.account.introduction.description")}
    >
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => resetOnboarding()}
        disabled={isResetting}
        data-testid={SETTINGS_PAGE_HANDLES.RESET_ONBOARDING_BUTTON}
      >
        <RotateCcw className="mr-2 size-mds-icon-sm" aria-hidden="true" />
        {t("settings.account.introduction.button")}
      </Button>
    </SettingsSection>
  );
}
