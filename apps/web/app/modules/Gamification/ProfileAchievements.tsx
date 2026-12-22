import { PERMISSIONS } from "@repo/shared";
import { Trophy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useUserGamificationProfile } from "~/api/queries/useUserGamificationProfile";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Progress } from "~/components/ui/progress";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";

import { AchievementCard } from "./AchievementCard";
import { AchievementIconCircle } from "./AchievementIconCircle";
import { getAchievementProgress } from "./gamification.utils";

type ProfileAchievementsProps = {
  userId: string;
};

const SECTION_CLASS_NAME =
  "flex h-full flex-col gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24";

const MAX_PREVIEW_BADGES = 4;

/** Rendered on the viewer's own profile only; the API rejects other users' profiles for now. */
export function ProfileAchievements({ userId }: ProfileAchievementsProps) {
  const { t } = useTranslation();
  const [isAllAchievementsOpen, setIsAllAchievementsOpen] = useState(false);
  const { hasAccess } = usePermissions({ required: PERMISSIONS.GAMIFICATION_READ });
  const { data: globalSettings } = useGlobalSettings();
  const {
    data: profile,
    isError,
    refetch,
  } = useUserGamificationProfile(userId, {
    enabled: hasAccess && Boolean(globalSettings?.gamificationEnabled),
  });

  const heading = (
    <h2 className="flex items-center gap-mds-8 text-base font-semibold text-mds-text">
      <Trophy className="size-4 text-mds-text-muted" aria-hidden="true" />
      {t("gamification.achievements")}
    </h2>
  );

  if (isError) {
    return (
      <section className={SECTION_CLASS_NAME}>
        {heading}
        <p className="text-sm text-mds-text-muted">{t("gamification.loadError")}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => void refetch()}
        >
          {t("gamification.retry")}
        </Button>
      </section>
    );
  }

  if (!profile) return null;

  const achievementsWithProgress = profile.achievements.map((achievement) => ({
    achievement,
    ...getAchievementProgress(achievement),
  }));
  const earnedAchievements = achievementsWithProgress.filter(
    ({ earnedLevelCount }) => earnedLevelCount > 0,
  );
  const lockedAchievements = achievementsWithProgress.filter(
    ({ earnedLevelCount }) => earnedLevelCount === 0,
  );
  const previewAchievements = [...earnedAchievements, ...lockedAchievements].slice(
    0,
    MAX_PREVIEW_BADGES,
  );
  const nextAchievement = achievementsWithProgress
    .filter(({ nextLevel }) => Boolean(nextLevel))
    .sort((first, second) => second.percent - first.percent)[0];
  const earnedSummary = t("profileView.badges.earnedCount", {
    earned: earnedAchievements.length,
    total: profile.achievements.length,
  });

  return (
    <section className={SECTION_CLASS_NAME}>
      <div className="flex items-center justify-between gap-mds-12">
        {heading}
        {profile.achievements.length > 0 && (
          <button
            type="button"
            className="text-sm font-semibold text-primary-700 hover:text-primary-800"
            onClick={() => setIsAllAchievementsOpen(true)}
          >
            {t("profileView.badges.showAll")}
          </button>
        )}
      </div>
      {profile.achievements.length === 0 ? (
        <p className="text-sm text-mds-text-muted">{t("gamification.achievementsEmpty")}</p>
      ) : (
        <ul className="grid grid-cols-4 gap-mds-8 py-mds-8">
          {previewAchievements.map(({ achievement, earnedLevelCount }) => {
            const isEarned = earnedLevelCount > 0;
            return (
              <li
                key={achievement.id}
                className="flex flex-col items-center gap-mds-12 text-center"
              >
                <AchievementIconCircle
                  achievement={achievement}
                  earnedLevelCount={earnedLevelCount}
                />
                <span
                  className={cn("line-clamp-2 text-xs", {
                    "text-mds-text-secondary": isEarned,
                    "text-mds-text-muted": !isEarned,
                  })}
                >
                  {achievement.title}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {profile.achievements.length > 0 && (
        <div className="mt-auto flex flex-col gap-mds-8 rounded-mds-field bg-mds-bg-page p-mds-16">
          {nextAchievement && (
            <>
              <div className="flex flex-col gap-mds-4">
                <span className="text-sm font-semibold text-mds-text">
                  {t("profileView.badges.next", { title: nextAchievement.achievement.title })}
                </span>
                <span className="line-clamp-2 text-xs text-mds-text-muted">
                  {nextAchievement.achievement.description}
                </span>
              </div>
              <Progress
                value={nextAchievement.percent}
                className="h-1.5 bg-mds-bg-subtle"
                aria-label={nextAchievement.achievement.title}
              />
            </>
          )}
          <span className="text-xs text-mds-text-muted">
            {earnedSummary}
            {" · "}
            {t("gamification.level", { level: profile.level })}
          </span>
        </div>
      )}

      <Dialog open={isAllAchievementsOpen} onOpenChange={setIsAllAchievementsOpen}>
        <DialogContent className="max-h-[85dvh] max-w-xl gap-mds-16 overflow-y-auto rounded-mds-card p-mds-32">
          <DialogHeader className="gap-mds-8">
            <DialogTitle className="font-mds-display text-2xl">
              {t("profileView.badges.dialogTitle")}
            </DialogTitle>
            <DialogDescription className="text-sm leading-6 text-mds-text-muted">
              {t("profileView.badges.dialogDescription", {
                earned: earnedAchievements.length,
                total: profile.achievements.length,
              })}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col divide-y divide-mds-border">
            {profile.achievements.map((achievement) => (
              <AchievementCard key={achievement.id} achievement={achievement} />
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </section>
  );
}
