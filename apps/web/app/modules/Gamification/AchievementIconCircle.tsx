import { Lock } from "lucide-react";

import { cn } from "~/lib/utils";

import { ACHIEVEMENT_ICON_COMPONENTS } from "./achievementIcons";

import type { UserAchievement } from "./gamification.types";

type AchievementIconCircleProps = {
  achievement: UserAchievement;
  earnedLevelCount: number;
  showLockWhenLocked?: boolean;
};

export function AchievementIconCircle({
  achievement,
  earnedLevelCount,
  showLockWhenLocked = false,
}: AchievementIconCircleProps) {
  const isEarned = earnedLevelCount > 0;
  const AchievementIcon =
    !isEarned && showLockWhenLocked ? Lock : ACHIEVEMENT_ICON_COMPONENTS[achievement.icon];
  const badgeImageUrl = isEarned
    ? achievement.levels[earnedLevelCount - 1]?.badgeImageUrl
    : undefined;

  return (
    <span
      className={cn(
        "flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full",
        isEarned ? "bg-primary-500 text-white" : "bg-mds-bg-subtle text-mds-text-muted",
      )}
    >
      {badgeImageUrl ? (
        <img src={badgeImageUrl} alt="" className="size-full object-cover" />
      ) : (
        <AchievementIcon className="size-5" aria-hidden="true" />
      )}
    </span>
  );
}
