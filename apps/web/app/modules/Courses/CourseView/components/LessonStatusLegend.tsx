import { useTranslation } from "react-i18next";

import { LessonProgressCircle } from "./LessonProgressCircle";

import type { ProgressBadgeKey } from "~/components/Badges/ProgressBadge";

const LEGEND_STATUSES: ProgressBadgeKey[] = ["completed", "inProgress", "notStarted", "blocked"];

/** Explains the lesson status circles of the chapter list. */
export const LessonStatusLegend = () => {
  const { t } = useTranslation();

  return (
    <ul
      aria-label={t("courseChapterView.other.statusLegend")}
      className="flex flex-wrap items-center gap-x-mds-16 gap-y-mds-8"
    >
      {LEGEND_STATUSES.map((status) => (
        <li key={status} className="flex items-center gap-x-mds-8 text-sm text-mds-text-muted">
          <LessonProgressCircle progress={status} size="sm" />
          {t(`courseChapterView.legend.${status}`)}
        </li>
      ))}
    </ul>
  );
};
