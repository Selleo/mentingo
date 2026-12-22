import { useTranslation } from "react-i18next";

import { useUserStatistics } from "~/api/queries/useUserStatistics";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { PROFILE_CARD_CLASS_NAME } from "../profile.styles";

type ProfileStatsProps = {
  certificateCount: number;
};

type ProfileStat = {
  label: string;
  value: number;
  unit?: string;
  meta: string;
};

export const ProfileStats = ({ certificateCount }: ProfileStatsProps) => {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data: statistics } = useUserStatistics(language);

  if (!statistics) return null;

  const { courseStats, lessonStats } = statistics.averageStats;

  const stats: ProfileStat[] = [
    {
      label: t("profileView.stats.completedCourses"),
      value: courseStats.completed,
      meta: t("profileView.stats.startedCourses", { count: courseStats.started }),
    },
    {
      label: t("profileView.stats.completedLessons"),
      value: lessonStats.completed,
      meta: t("profileView.stats.completionRate", {
        rate: Math.round(lessonStats.completionRate),
      }),
    },
    {
      label: t("profileView.stats.certificates"),
      value: certificateCount,
      meta: t("profileView.stats.certificatesMeta"),
    },
    {
      label: t("profileView.stats.longestStreak"),
      value: statistics.streak.longest,
      unit: t("profileView.stats.daysUnit", { count: statistics.streak.longest }),
      meta: t("profileView.stats.currentStreak", { count: statistics.streak.current }),
    },
  ];

  return (
    <section
      aria-label={t("profileView.stats.title")}
      className={cn(PROFILE_CARD_CLASS_NAME, "grid grid-cols-2 lg:grid-cols-4")}
    >
      {stats.map(({ label, value, unit, meta }, index) => (
        <div
          key={label}
          className={cn("flex flex-col gap-mds-8 px-mds-24 py-mds-24", {
            "border-l border-mds-border": index % 2 === 1,
            "lg:border-l": index > 0,
            "border-t border-mds-border lg:border-t-0": index > 1,
          })}
        >
          <p className="text-sm text-mds-text-secondary">{label}</p>
          <p className="font-mds-display text-mds-h4 text-mds-text">
            {value}
            {unit && <span className="ml-1 text-sm text-mds-text-muted">{unit}</span>}
          </p>
          <p className="text-xs text-mds-text-muted">{meta}</p>
        </div>
      ))}
    </section>
  );
};
