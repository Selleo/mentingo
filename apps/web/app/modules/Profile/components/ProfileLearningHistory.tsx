import { Link } from "@remix-run/react";
import { Activity, BookOpen } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useStudentCourses } from "~/api/queries/useStudentCourses";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { PROFILE_CARD_CLASS_NAME } from "../profile.styles";

const MAX_HISTORY_ITEMS = 4;

export const ProfileLearningHistory = () => {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data: courses = [] } = useStudentCourses({ language });

  const historyCourses = [...courses]
    .filter((course) => course.isCompleted || course.progressPercentage > 0)
    .sort((first, second) => Number(second.isCompleted) - Number(first.isCompleted))
    .slice(0, MAX_HISTORY_ITEMS);

  return (
    <section className={cn(PROFILE_CARD_CLASS_NAME, "flex h-full flex-col gap-mds-16 p-mds-24")}>
      <h2 className="flex items-center gap-mds-8 text-base font-semibold text-mds-text">
        <Activity className="size-4 text-mds-text-muted" aria-hidden="true" />
        {t("profileView.learningHistory.title")}
      </h2>
      {historyCourses.length === 0 ? (
        <p className="text-sm text-mds-text-muted">{t("profileView.learningHistory.empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-mds-border">
          {historyCourses.map((course) => (
            <li key={course.id}>
              <Link
                to={`/course/${course.id}`}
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
                  <span className="truncate text-sm font-semibold text-mds-text">
                    {course.title}
                  </span>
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
      )}
    </section>
  );
};
