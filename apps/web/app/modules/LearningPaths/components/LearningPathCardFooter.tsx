import { Link } from "@remix-run/react";
import { Play, UserPlus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";

import { LEARNING_PATH_CARD_HANDLES } from "../../../../e2e/data/learning-paths/handles";
import { findCurrentPathCourse, getNextCourseActionKey } from "../utils/learningPathCourses";

import type { LearningPathListItem } from "./learningPaths.types";
import type { ReactNode } from "react";

type LearningPathCardFooterProps = {
  learningPath: Pick<LearningPathListItem, "courses" | "isEnrolled">;
  isPending: boolean;
  onEnrollCurrentUser?: () => Promise<void>;
  languageSelector?: ReactNode;
  enrollmentDrawer?: ReactNode;
};

export function LearningPathCardFooter({
  learningPath: { courses, isEnrolled },
  isPending,
  onEnrollCurrentUser,
  languageSelector,
  enrollmentDrawer,
}: LearningPathCardFooterProps) {
  const { t } = useTranslation();

  const nextCourse = isEnrolled ? (findCurrentPathCourse(courses) ?? courses[0]) : undefined;
  const canSelfEnroll = !isEnrolled && Boolean(onEnrollCurrentUser);

  if (!languageSelector && !enrollmentDrawer && !nextCourse && !canSelfEnroll) return null;

  return (
    <footer className="mt-auto flex flex-wrap items-center justify-between gap-mds-12 border-t border-mds-border pt-mds-16">
      {languageSelector}
      <div className="flex flex-wrap items-center gap-mds-8">
        {nextCourse && (
          <Button size="sm" className="gap-mds-8" asChild>
            <Link
              to={`/course/${nextCourse.courseId}`}
              data-testid={LEARNING_PATH_CARD_HANDLES.CONTINUE_BUTTON}
            >
              <Play className="size-4" fill="currentColor" aria-hidden />
              {t(getNextCourseActionKey(courses))}
            </Link>
          </Button>
        )}
        {canSelfEnroll && (
          <Button
            type="button"
            size="sm"
            className="gap-mds-8"
            disabled={isPending}
            data-testid={LEARNING_PATH_CARD_HANDLES.ENROLL_BUTTON}
            onClick={() => void onEnrollCurrentUser?.()}
          >
            <UserPlus className="size-4" aria-hidden />
            {t("learningPathsView.enrollment.enroll")}
          </Button>
        )}
        {enrollmentDrawer}
      </div>
    </footer>
  );
}
