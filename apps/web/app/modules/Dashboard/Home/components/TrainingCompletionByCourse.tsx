import { Link } from "@remix-run/react";
import { orderBy } from "lodash-es";
import { useTranslation } from "react-i18next";

import { toBreakdownStatusBar } from "~/modules/Reports/utils/reportCharts.utils";

import { DASHBOARD_WIDGET_HANDLES } from "../../../../../e2e/data/dashboard/handles";

import type { ReportBreakdownItem } from "~/modules/Reports/types/reportCharts.types";

const VISIBLE_COURSES = 5;

type TrainingCompletionByCourseProps = { courses: ReportBreakdownItem[] };

/** Completed and started shares of the courses with the most enrolments. */
export function TrainingCompletionByCourse({ courses }: TrainingCompletionByCourseProps) {
  const { t } = useTranslation();
  const bars = orderBy(courses, "courseEnrollments", "desc")
    .slice(0, VISIBLE_COURSES)
    .map(toBreakdownStatusBar);

  return (
    <div className="flex min-h-full flex-col justify-between gap-mds-12 px-5 pb-4">
      <ul
        className="flex flex-1 flex-col justify-around gap-mds-8"
        data-testid={DASHBOARD_WIDGET_HANDLES.COURSE_BARS}
      >
        {bars.map((course) => (
          <li key={course.id} className="flex flex-col gap-mds-8">
            <div className="flex items-baseline justify-between gap-mds-12 text-sm font-semibold text-mds-text">
              <span className="min-w-0 truncate" title={course.label}>
                {course.label}
              </span>
              <span className="tabular-nums">{course.completionLabel}</span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-mds-pill bg-neutral-200" aria-hidden>
              <div className="h-full bg-primary-700" style={{ width: `${course.completed}%` }} />
              <div className="h-full bg-primary-300" style={{ width: `${course.inProgress}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-mds-16 text-xs text-mds-text-muted">
        <span className="flex items-center gap-mds-8">
          <span className="size-2 rounded-full bg-primary-700" aria-hidden />
          {t("dashboardHome.widgets.training_completion.completed")}
        </span>
        <span className="flex items-center gap-mds-8">
          <span className="size-2 rounded-full bg-primary-300" aria-hidden />
          {t("dashboardHome.widgets.training_completion.inProgress")}
        </span>
        <Link
          to="/reports"
          className="ml-auto text-sm font-semibold text-primary-700 hover:underline"
        >
          {t("dashboardHome.kpis.details")}
        </Link>
      </div>
    </div>
  );
}
