import { Link } from "@remix-run/react";
import { Play } from "lucide-react";
import { useTranslation } from "react-i18next";

import DefaultPhotoCourse from "~/assets/svgs/default-photo-course.svg";
import { buttonVariants } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import {
  DASHBOARD_STUDENT_HANDLES,
  DASHBOARD_WIDGET_HANDLES,
} from "../../../../../e2e/data/dashboard/handles";
import { getContinueLearningPath } from "../utils/continueLearning.utils";

import { DashboardWidgetCard } from "./WidgetCard";

import type { ContinueLearningCourse } from "../utils/continueLearning.utils";

type ContinueLearningHeroProps = { title: string; course: ContinueLearningCourse };

/** The widest form of the widget: one course to pick up again. */
export function ContinueLearningHero({ title, course }: ContinueLearningHeroProps) {
  const { t } = useTranslation();
  const progress = course.progressPercentage;

  return (
    <DashboardWidgetCard
      className="border-transparent bg-brand text-contrast"
      testId={DASHBOARD_WIDGET_HANDLES.STUDENT_CONTINUE_LEARNING}
    >
      <Link
        to={getContinueLearningPath(course)}
        data-testid={DASHBOARD_STUDENT_HANDLES.continueCourse(course.courseId)}
        className="group flex h-full min-h-0 gap-mds-16 p-mds-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-contrast"
      >
        <div className="flex min-w-0 flex-1 flex-col items-start gap-mds-12 p-mds-16">
          <h2 className="rounded-mds-field-sm border border-current px-mds-12 py-mds-4 text-xs font-semibold uppercase tracking-wide">
            {title}
          </h2>
          <h3 className="line-clamp-3 font-mds-display text-2xl font-semibold leading-snug">
            {course.title}
          </h3>
          {course.lesson?.title && (
            <p
              data-testid={DASHBOARD_STUDENT_HANDLES.CONTINUE_NEXT_LESSON}
              className="line-clamp-2 text-sm"
            >
              {t("dashboardHome.widgets.studentTiles.continueLearning.nextLesson", {
                title: course.lesson.title,
              })}
            </p>
          )}
          <div className="mt-auto flex w-full items-center gap-mds-12">
            <div className="h-1.5 flex-1 overflow-hidden rounded-mds-pill bg-[color-mix(in_srgb,var(--contrast)_30%,transparent)]">
              <div
                className="h-full rounded-mds-pill bg-contrast"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-sm font-semibold">{progress}%</span>
          </div>
          <span
            className={cn(
              buttonVariants({ variant: "outline" }),
              "gap-2 border-transparent bg-contrast text-brand group-hover:opacity-90",
            )}
          >
            <Play className="size-4" aria-hidden />
            {t("dashboardHome.widgets.studentTiles.continueLearning.resume")}
          </span>
        </div>
        <img
          src={course.thumbnailUrl || DefaultPhotoCourse}
          alt=""
          className="hidden h-full w-[45%] rounded-mds-field-sm object-cover sm:block"
          onError={(event) => {
            event.currentTarget.src = DefaultPhotoCourse;
          }}
        />
      </Link>
    </DashboardWidgetCard>
  );
}
