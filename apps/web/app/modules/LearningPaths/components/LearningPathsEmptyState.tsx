import { useTranslation } from "react-i18next";

import { Icon } from "~/components/Icon";

export function LearningPathsEmptyState() {
  const { t } = useTranslation();

  return (
    <div className="rounded-mds-card border border-dashed border-mds-border-strong p-mds-32">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <div className="rounded-lg border border-mds-border bg-mds-bg-surface p-mds-16">
          <Icon name="EmptyCourse" className="text-neutral-900" />
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-base font-semibold text-mds-text">
            {t("learningPathsView.empty.title")}
          </p>
          <p className="text-sm text-mds-text-muted">{t("learningPathsView.empty.description")}</p>
        </div>
      </div>
    </div>
  );
}
