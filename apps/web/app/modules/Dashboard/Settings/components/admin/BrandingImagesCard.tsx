import { useTranslation } from "react-i18next";

import { SettingsSection } from "../SettingsSection";

import type { ReactNode } from "react";

export const BrandingImagesCard = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();

  return (
    <SettingsSection
      id="branding-images"
      title={t("brandingImages.title")}
      description={t("brandingImages.description")}
      contentClassName="flex flex-col gap-mds-24"
    >
      {children}
    </SettingsSection>
  );
};
