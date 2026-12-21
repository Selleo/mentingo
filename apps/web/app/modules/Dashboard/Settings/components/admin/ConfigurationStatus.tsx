import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useConfigurationState } from "~/api/queries/admin/useConfigurationState";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { EnvSetupDialog } from "~/modules/Dashboard/components/ConfigurationDialog";

import { SettingsSection } from "../SettingsSection";

export function ConfigurationStatus() {
  const { t } = useTranslation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const { data: configurationState, isLoading } = useConfigurationState({
    enabled: true,
  });

  const showWarning =
    configurationState && configurationState.hasIssues && !configurationState.isWarningDismissed;

  return (
    <>
      <SettingsSection
        id="environment-configuration"
        className={cn({ "border-2 border-warning-500": showWarning })}
        title={t("environmentConfigurationView.header")}
        description={t("environmentConfigurationView.description")}
        contentClassName="flex items-center lg:justify-end"
      >
        <Button
          variant="outline"
          onClick={() => setIsDialogOpen(true)}
          disabled={isLoading || !configurationState}
        >
          {isLoading
            ? t("environmentConfigurationView.button.loading")
            : t("environmentConfigurationView.button.viewStatus")}
        </Button>
      </SettingsSection>

      {configurationState && (
        <EnvSetupDialog
          data={configurationState}
          isOpen={isDialogOpen}
          onOpenChange={setIsDialogOpen}
        />
      )}
    </>
  );
}
