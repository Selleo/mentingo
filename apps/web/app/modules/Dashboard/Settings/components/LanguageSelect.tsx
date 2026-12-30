import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useChangeLanguage } from "~/api/mutations/useChangeLanguage";
import { useCurrentLanguage } from "~/api/mutations/useCurrentLanguage";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";

import { SettingsSection } from "./SettingsSection";

import type { SupportedLanguages } from "@repo/shared";

const FIELD_LABEL_CLASS_NAME = "text-sm font-semibold text-mds-text";

export default function LanguageSelect() {
  const { t } = useTranslation();
  const { mutate: changeLanguage, isPending } = useChangeLanguage();
  const { language: currentLanguage } = useCurrentLanguage();

  const changeInterfaceLanguage = (language: SupportedLanguages) => changeLanguage({ language });

  return (
    <SettingsSection
      id="change-language"
      title={t("settings.account.languageRegion.title")}
      description={t("settings.account.languageRegion.description")}
      contentClassName="flex flex-col gap-mds-8"
    >
      <Label htmlFor="language" className={FIELD_LABEL_CLASS_NAME}>
        {t("settings.account.languageRegion.interfaceLanguage")}
      </Label>
      <Select value={currentLanguage} onValueChange={changeInterfaceLanguage} disabled={isPending}>
        <SelectTrigger id="language" data-testid={SETTINGS_PAGE_HANDLES.LANGUAGE_SELECT}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.values(SUPPORTED_LANGUAGES).map((language) => (
            <SelectItem
              key={language}
              value={language}
              data-testid={SETTINGS_PAGE_HANDLES.languageOption(language)}
            >
              {t(`common.languages.${language}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingsSection>
  );
}
