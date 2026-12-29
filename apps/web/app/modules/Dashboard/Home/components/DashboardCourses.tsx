import { Link } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useStudentDashboardSummary } from "~/api/queries/useStudentDashboardSummary";
import DefaultPhotoCourse from "~/assets/svgs/default-photo-course.svg";
import { usePermissions } from "~/hooks/usePermissions";

import { DASHBOARD_STUDENT_HANDLES } from "../../../../../e2e/data/dashboard/handles";
import { getDashboardCourses } from "../utils/continueLearning.utils";

/** The person's started and assigned courses under the widgets. */
export function DashboardCourses() {
  const { hasAccess } = usePermissions({ required: PERMISSIONS.COURSE_READ_ASSIGNED });

  if (!hasAccess) return null;

  return <DashboardCourseList />;
}

function DashboardCourseList() {
  const { t } = useTranslation();
  const { data } = useStudentDashboardSummary();
  const courses = data ? getDashboardCourses(data) : [];

  if (courses.length === 0) return null;

  return (
    <section className="flex flex-col gap-mds-12" data-testid={DASHBOARD_STUDENT_HANDLES.COURSES}>
      <div>
        <h2 className="font-mds-display text-lg font-semibold text-mds-text">
          {t("dashboardHome.courses.title")}
        </h2>
        <p className="body-sm text-mds-text-muted">{t("dashboardHome.courses.description")}</p>
      </div>
      <ul className="flex snap-x gap-mds-16 overflow-x-auto pb-mds-8">
        {courses.map((course) => (
          <li key={course.courseId} className="w-72 shrink-0 snap-start">
            <Link
              to={course.path}
              data-testid={DASHBOARD_STUDENT_HANDLES.course(course.courseId)}
              className="relative flex h-44 flex-col justify-end gap-mds-8 overflow-hidden rounded-mds-card p-mds-16 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-300"
            >
              <img
                src={course.thumbnailUrl || DefaultPhotoCourse}
                alt=""
                className="absolute inset-0 size-full object-cover"
                onError={(event) => {
                  event.currentTarget.src = DefaultPhotoCourse;
                }}
              />
              <span className="absolute inset-0 bg-gradient-to-t from-[rgba(0,0,0,0.85)] via-[rgba(0,0,0,0.5)] to-transparent" />
              {course.isRequired && (
                <span className="absolute left-mds-12 top-mds-12 rounded-mds-pill bg-warning-50 px-mds-8 py-mds-4 text-xs font-semibold text-warning-800">
                  {t("dashboardHome.courses.assigned")}
                </span>
              )}
              <h3 className="relative line-clamp-2 font-mds-display font-semibold leading-snug">
                {course.title}
              </h3>
              {course.progress !== undefined && (
                <span className="relative flex items-center gap-mds-8 text-xs font-semibold">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-mds-pill bg-[rgba(255,255,255,0.3)]">
                    <span
                      className="block h-full rounded-mds-pill bg-white"
                      style={{ width: `${course.progress}%` }}
                    />
                  </span>
                  {course.progress}%
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
