import { Link } from "@remix-run/react";
import { Activity, BookOpen } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useLearningHistory } from "~/api/queries/useLearningHistory";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import Loader from "~/modules/common/Loader/Loader";

import { PROFILE_CARD_CLASS_NAME } from "../profile.styles";

export const ProfileLearningHistory = () => {
  const { t } = useTranslation();
  const { data: courses, isError, refetch } = useLearningHistory();

  const renderHistory = () => {
    if (isError && !courses) {
      return (
        <>
          <p className="text-sm text-mds-text-muted">
            {t("profileView.learningHistory.loadError")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => void refetch()}
          >
            {t("gamification.retry")}
          </Button>
        </>
      );
    }

    if (!courses) return <Loader />;

    if (courses.length === 0) {
      return (
        <p className="text-sm text-mds-text-muted">{t("profileView.learningHistory.empty")}</p>
      );
    }

    return (
      <ul className="flex flex-col divide-y divide-mds-border">
        {courses.map((course) => (
          <li key={course.courseId}>
            <Link
              to={`/course/${course.slug}`}
              className="flex items-center gap-mds-12 py-mds-8 hover:opacity-80"
            >
              {course.thumbnailUrl ? (
                <img
                  src={course.thumbnailUrl}
                  alt=""
                  className="h-10 w-14 shrink-0 rounded-mds-field-sm object-cover"
                />
              ) : (
                <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-mds-field-sm bg-primary-50 text-primary-700">
                  <BookOpen className="size-4" aria-hidden="true" />
                </span>
              )}
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold text-mds-text">{course.title}</span>
                <span className="text-xs text-mds-text-muted">
                  {course.isCompleted
                    ? t("profileView.learningHistory.completed")
                    : t("profileView.learningHistory.inProgress", {
                        progress: course.progressPercentage,
                      })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <section className={cn(PROFILE_CARD_CLASS_NAME, "flex h-full flex-col gap-mds-16 p-mds-24")}>
      <h2 className="flex items-center gap-mds-8 text-base font-semibold text-mds-text">
        <Activity className="size-4 text-mds-text-muted" aria-hidden="true" />
        {t("profileView.learningHistory.title")}
      </h2>
      {renderHistory()}
    </section>
  );
};
