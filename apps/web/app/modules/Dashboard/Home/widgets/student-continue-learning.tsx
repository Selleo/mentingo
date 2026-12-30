import { Link } from "@remix-run/react";
import { DASHBOARD_WIDGET_SIZES, DASHBOARD_WIDGET_TYPES } from "@repo/shared";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useStudentDashboardSummary } from "~/api/queries/useStudentDashboardSummary";
import DefaultPhotoCourse from "~/assets/svgs/default-photo-course.svg";
import { cn } from "~/lib/utils";

import {
  DASHBOARD_STUDENT_HANDLES,
  DASHBOARD_WIDGET_HANDLES,
} from "../../../../../e2e/data/dashboard/handles";
import { ContinueLearningHero } from "../components/ContinueLearningHero";
import { DashboardWidgetQueryState } from "../components/DashboardWidgetQueryState";
import {
  DashboardWidgetCard,
  DashboardWidgetContent,
  DashboardWidgetHeader,
} from "../components/WidgetCard";
import { getContinueLearningPath } from "../utils/continueLearning.utils";
import { DASHBOARD_WIDGET_REGISTRY } from "../widgetRegistry";

import type { DashboardWidgetSize } from "../types";

export function WidgetStudentContinueLearning({
  widgetSize = DASHBOARD_WIDGET_SIZES.TWO_BY_ONE,
}: {
  widgetSize?: DashboardWidgetSize;
}) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useStudentDashboardSummary();
  const metadata = DASHBOARD_WIDGET_REGISTRY[DASHBOARD_WIDGET_TYPES.CONTINUE_LEARNING];
  const courses = data?.continueLearningCourses ?? [];
  const isCompact = widgetSize === DASHBOARD_WIDGET_SIZES.TWO_BY_ONE;

  const renderWidgetContent = () => {
    if (isLoading || isError) {
      return (
        <DashboardWidgetQueryState
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
        />
      );
    }

    if (courses.length === 0) {
      return (
        <div
          data-testid={DASHBOARD_WIDGET_HANDLES.EMPTY_STATE}
          className={cn(
            "flex h-full items-center justify-center text-center text-neutral-800",
            !isCompact && "min-h-32",
          )}
        >
          {t("dashboardHome.widgets.studentTiles.continueLearning.empty")}
        </div>
      );
    }

    return (
      <div className={isCompact ? "space-y-2" : "space-y-3"}>
        {courses.map((course, courseIndex) => {
          const progress = course.progressPercentage;
          const destination = getContinueLearningPath(course);

          if (!isCompact && courseIndex === 0) {
            return (
              <Link
                key={course.courseId}
                to={destination}
                data-testid={DASHBOARD_STUDENT_HANDLES.continueCourse(course.courseId)}
                className="group relative flex min-h-40 items-end overflow-hidden rounded-mds-card bg-brand p-mds-16 text-contrast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2"
              >
                <img
                  src={course.thumbnailUrl || DefaultPhotoCourse}
                  alt=""
                  className="absolute inset-y-mds-8 right-mds-8 w-2/5 rounded-mds-field-sm object-cover"
                  onError={(event) => {
                    event.currentTarget.src = DefaultPhotoCourse;
                  }}
                />
                <div className="flex w-3/5 min-w-0 flex-col gap-mds-8 pr-mds-16">
                  <h3 className="line-clamp-3 font-mds-display text-lg font-semibold leading-snug">
                    {course.title}
                  </h3>
                  {course.lesson?.title && (
                    <p
                      data-testid={DASHBOARD_STUDENT_HANDLES.CONTINUE_NEXT_LESSON}
                      className="line-clamp-1 text-xs"
                    >
                      {t("dashboardHome.widgets.studentTiles.continueLearning.nextLesson", {
                        title: course.lesson.title,
                      })}
                    </p>
                  )}
                  <div className="flex items-center gap-mds-8">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-mds-pill bg-[color-mix(in_srgb,var(--contrast)_30%,transparent)]">
                      <div
                        className="h-full rounded-mds-pill bg-contrast"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold">{progress}%</span>
                  </div>
                </div>
              </Link>
            );
          }

          return (
            <Link
              key={course.courseId}
              to={destination}
              data-testid={DASHBOARD_STUDENT_HANDLES.continueCourse(course.courseId)}
              className={cn(
                "group grid items-center rounded-mds-card border border-neutral-100 transition-colors hover:border-primary-200 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700",
                isCompact
                  ? "grid-cols-[4rem_minmax(0,1fr)_auto] gap-2 py-1 pl-1 pr-2"
                  : "grid-cols-[6rem_minmax(0,1fr)_auto] gap-3 py-2 pl-2 pr-3",
              )}
            >
              <img
                src={course.thumbnailUrl || DefaultPhotoCourse}
                alt=""
                className={cn(
                  "rounded-mds-control object-cover",
                  isCompact ? "h-12 w-16" : "h-16 w-24",
                )}
                onError={(event) => {
                  event.currentTarget.src = DefaultPhotoCourse;
                }}
              />
              <div className="min-w-0">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <h3 className="body-sm-md min-w-0 line-clamp-1 text-neutral-950">
                    {course.title}
                  </h3>
                  <span className="details-md whitespace-nowrap text-neutral-800">{progress}%</span>
                </div>
                <div
                  className={cn(
                    "h-1.5 overflow-hidden rounded-full bg-neutral-100",
                    isCompact ? "mt-1.5" : "mt-2",
                  )}
                >
                  <div
                    className="h-full rounded-full bg-primary-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                {!isCompact && (
                  <p
                    data-testid={DASHBOARD_STUDENT_HANDLES.CONTINUE_NEXT_LESSON}
                    className="details mt-1.5 line-clamp-1 text-neutral-800"
                  >
                    {course.lesson?.title
                      ? t("dashboardHome.widgets.studentTiles.continueLearning.nextLesson", {
                          title: course.lesson.title,
                        })
                      : t("dashboardHome.widgets.studentTiles.continueLearning.openCourse")}
                  </p>
                )}
              </div>
              <ChevronRight
                className="size-4 text-neutral-500 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-700"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    );
  };

  const [firstCourse] = courses;
  if (widgetSize === DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO && firstCourse) {
    return <ContinueLearningHero title={t(metadata.titleKey)} course={firstCourse} />;
  }

  return (
    <DashboardWidgetCard testId={DASHBOARD_WIDGET_HANDLES.STUDENT_CONTINUE_LEARNING}>
      <DashboardWidgetHeader
        title={t(metadata.titleKey)}
        icon={metadata.icon}
        dataScope={metadata.dataScope}
        iconClassName={metadata.iconClassName}
        iconContainerClassName={metadata.iconContainerClassName}
      />
      <DashboardWidgetContent className={isCompact ? "px-2 pb-2" : "px-3 pb-3"}>
        {renderWidgetContent()}
      </DashboardWidgetContent>
    </DashboardWidgetCard>
  );
}
