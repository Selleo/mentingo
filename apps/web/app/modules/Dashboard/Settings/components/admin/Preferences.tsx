import { useTranslation } from "react-i18next";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { GlobalPreferences } from "./GlobalPreferences";

import type { GlobalSettings } from "../../types";

interface AdminPreferencesProps {
  globalSettings: GlobalSettings;
}

export default function AdminPreferences({ globalSettings }: AdminPreferencesProps) {
  const { t } = useTranslation();

  return (
    <SettingsSection
      id="admin-preferences"
      data-testid={SETTINGS_PAGE_HANDLES.ADMIN_PREFERENCES_CARD}
      title={t("adminPreferences.courseSettings")}
      description={t("adminPreferences.subHeader")}
    >
      <GlobalPreferences globalSettings={globalSettings} />
    </SettingsSection>
  );
}
