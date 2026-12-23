import { useTranslation } from "react-i18next";

import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { AchievementIconCircle } from "./AchievementIconCircle";
import { getAchievementProgress } from "./gamification.utils";

import type { UserAchievement } from "./gamification.types";

type AchievementCardProps = {
  achievement: UserAchievement;
};

export function AchievementCard({ achievement }: AchievementCardProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { earnedLevelCount, lastEarnedAt, nextLevel } = getAchievementProgress(achievement);
  const hasLevels = achievement.levels.length > 1;

  const getStatus = () => {
    if (lastEarnedAt) {
      return new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
        new Date(lastEarnedAt),
      );
    }

    if (nextLevel && achievement.progress > 0) {
      return t("gamification.progress", {
        value: Math.min(achievement.progress, nextLevel.threshold),
        threshold: nextLevel.threshold,
      });
    }

    return t("profileView.badges.toEarn");
  };

  return (
    <li className="flex items-center gap-mds-16 py-mds-12">
      <AchievementIconCircle
        achievement={achievement}
        earnedLevelCount={earnedLevelCount}
        showLockWhenLocked
      />
      <div className="flex min-w-0 flex-1 flex-col gap-mds-4">
        <span className="text-sm font-semibold text-mds-text">{achievement.title}</span>
        <span className="text-xs text-mds-text-muted">{achievement.description}</span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-mds-4 text-right text-xs text-mds-text-muted">
        <span>{getStatus()}</span>
        {hasLevels && earnedLevelCount > 0 && (
          <span>
            {t("gamification.levelOf", {
              level: earnedLevelCount,
              total: achievement.levels.length,
            })}
          </span>
        )}
      </div>
    </li>
  );
}
