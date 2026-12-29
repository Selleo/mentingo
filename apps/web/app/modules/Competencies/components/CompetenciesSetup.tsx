import { useId } from "react";
import { useTranslation } from "react-i18next";

import { Card } from "~/components/ui/card";

import { CompetenciesCategories } from "./CompetenciesCategories";
import { CompetenciesSettings } from "./CompetenciesSettings";

type CompetenciesSetupProps = { warningDays: number | null };

export function CompetenciesSetup({ warningDays }: CompetenciesSetupProps) {
  const { t } = useTranslation();
  const categoriesTitleId = useId();
  const remindersTitleId = useId();

  return (
    <div className="grid min-w-0 items-start gap-mds-24 xl:grid-cols-2">
      <Card role="region" aria-labelledby={categoriesTitleId} className="min-w-0 overflow-hidden">
        <header className="space-y-1 px-6 pt-6">
          <h2 id={categoriesTitleId} className="h6 text-mds-text">
            {t("competencies.categories.title")}
          </h2>
          <p className="body-sm text-mds-text-muted">{t("competencies.categories.description")}</p>
        </header>
        <CompetenciesCategories />
      </Card>
      <Card role="region" aria-labelledby={remindersTitleId} className="min-w-0 overflow-hidden">
        <header className="space-y-1 px-6 pt-6">
          <h2 id={remindersTitleId} className="h6 text-mds-text">
            {t("competencies.setupSection.settingsTitle")}
          </h2>
          <p className="body-sm text-mds-text-muted">
            {t("competencies.setupSection.settingsDescription")}
          </p>
        </header>
        <CompetenciesSettings key={String(warningDays)} currentWarningDays={warningDays} />
      </Card>
    </div>
  );
}
