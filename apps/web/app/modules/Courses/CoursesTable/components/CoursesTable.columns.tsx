import { COURSE_ORIGIN_TYPES, COURSE_STATUSES, COURSE_TYPE } from "@repo/shared";
import { format } from "date-fns";
import { BookOpen } from "lucide-react";

import { createSelectColumn, type RowRangeSelection } from "~/components/DataTable";
import SortButton from "~/components/TableSortButton/TableSortButton";
import { Badge } from "~/components/ui/badge";
import { StatusBadge } from "~/components/ui/status-badge";
import { formatHtmlString } from "~/lib/formatters/formatHtmlString";
import { CourseBulkActions } from "~/modules/Admin/Courses/components/CourseBulkActions";
import { getCourseStatus } from "~/modules/Admin/Courses/utils";
import { formatDuration } from "~/modules/Courses/utils/formatDuration";

import { COURSES_PAGE_HANDLES } from "../../../../../e2e/data/courses/handles";

import type { CourseType } from "@repo/shared";
import type { ColumnDef } from "@tanstack/react-table";
import type { TFunction } from "i18next";
import type { GetAllCategoriesResponse, GetAllCoursesResponse } from "~/api/generated-api";
import type { CourseStatus } from "~/api/queries/useCourses";

export type CoursesTableCourse = GetAllCoursesResponse["data"][number] & {
  courseType?: CourseType;
};

type CoursesTableColumnsOptions = {
  t: TFunction;
  canManageCourses: boolean;
  categories: GetAllCategoriesResponse["data"];
  rowRangeSelection: RowRangeSelection;
  onDuplicateCourse: (courseId: string) => void;
};

const COURSE_STATUS_VARIANTS = {
  [COURSE_STATUSES.PUBLISHED]: "brand",
  [COURSE_STATUSES.PRIVATE]: "progress",
  [COURSE_STATUSES.DRAFT]: "neutral",
} as const;

const COURSES_WITH_ORIGIN_BADGE: CoursesTableCourse["originType"][] = [
  COURSE_ORIGIN_TYPES.MASTER,
  COURSE_ORIGIN_TYPES.EXPORTED,
];

const getCourseSummary = (course: CoursesTableCourse, t: TFunction) =>
  [
    course.category,
    course.estimatedDurationMinutes && formatDuration(course.estimatedDurationMinutes * 60, t),
  ]
    .filter(Boolean)
    .join(" · ");

const buildTitleColumn = (t: TFunction): ColumnDef<CoursesTableCourse> => ({
  accessorKey: "title",
  header: ({ table, column }) => {
    const categoryColumn = table.getColumn("category");

    return (
      <div className="flex items-center gap-mds-16">
        <SortButton<CoursesTableCourse> column={column}>
          {t("adminCoursesView.field.title")}
        </SortButton>
        {categoryColumn && (
          <SortButton<CoursesTableCourse> column={categoryColumn}>
            {t("adminCoursesView.field.category")}
          </SortButton>
        )}
      </div>
    );
  },
  cell: ({ row }) => (
    <div className="flex min-w-60 max-w-md items-center gap-mds-12">
      {row.original.thumbnailUrl ? (
        <img
          src={row.original.thumbnailUrl}
          alt=""
          loading="lazy"
          className="aspect-video h-10 shrink-0 rounded-mds-button object-cover"
        />
      ) : (
        <span className="flex aspect-video h-10 shrink-0 items-center justify-center rounded-mds-button bg-primary-50 text-primary-700">
          <BookOpen className="size-4" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="line-clamp-2 text-sm font-bold leading-snug text-mds-text">
          {formatHtmlString(row.original.title)}
        </p>
        <p className="truncate text-xs leading-snug text-mds-text-muted">
          {getCourseSummary(row.original, t)}
        </p>
      </div>
    </div>
  ),
});

const buildAuthorColumn = (t: TFunction): ColumnDef<CoursesTableCourse> => ({
  accessorKey: "author",
  header: ({ column }) => (
    <SortButton<CoursesTableCourse> column={column}>
      {t("adminCoursesView.field.author")}
    </SortButton>
  ),
  cell: ({ row }) => <span className="text-neutral-800">{row.original.author}</span>,
});

const buildEnrolledColumn = (t: TFunction): ColumnDef<CoursesTableCourse> => ({
  accessorKey: "enrolledParticipantCount",
  // The managed courses endpoint cannot sort by this count.
  header: t("adminCoursesView.field.enrolled"),
  cell: ({ row }) => (
    <span className="text-neutral-800">{row.original.enrolledParticipantCount}</span>
  ),
});

const buildCourseTypeColumn = (t: TFunction): ColumnDef<CoursesTableCourse> => ({
  accessorKey: "courseType",
  header: t("adminCoursesView.field.type"),
  cell: ({ row }) => {
    const courseType = row.original.courseType ?? COURSE_TYPE.DEFAULT;

    if (courseType !== COURSE_TYPE.SCORM) {
      return (
        <span
          className="text-neutral-800"
          data-testid={COURSES_PAGE_HANDLES.rowTypeBadge(row.original.id)}
          data-course-type={courseType}
        >
          -
        </span>
      );
    }

    return (
      <Badge
        data-testid={COURSES_PAGE_HANDLES.rowTypeBadge(row.original.id)}
        data-course-type={courseType}
        variant="success"
        className="w-max"
      >
        {t("adminCoursesView.field.scorm")}
      </Badge>
    );
  },
});

const buildManagementColumns = ({
  t,
  categories,
  rowRangeSelection,
  onDuplicateCourse,
}: CoursesTableColumnsOptions) => {
  const selectColumn = createSelectColumn<CoursesTableCourse>({
    rowRangeSelection,
    getCheckboxTestId: (course) => COURSES_PAGE_HANDLES.rowCheckbox(course.id),
    selectAllLabel: t("common.dataTable.selectAll"),
    selectRowLabel: t("common.dataTable.selectRow"),
  });

  const statusColumn: ColumnDef<CoursesTableCourse> = {
    accessorKey: "status",
    header: t("adminCoursesView.field.state"),
    cell: ({ row }) => {
      if (row.original.isArchived) {
        return (
          <StatusBadge variant="neutral" hasDot>
            {t("common.other.archived")}
          </StatusBadge>
        );
      }

      const status = row.original.status as CourseStatus;

      return (
        <StatusBadge variant={COURSE_STATUS_VARIANTS[status]} hasDot>
          {getCourseStatus(status, t)}
        </StatusBadge>
      );
    },
  };

  const sharedCourseColumn: ColumnDef<CoursesTableCourse> = {
    accessorKey: "originType",
    header: t("adminCoursesView.field.sharedCourse"),
    cell: ({ row }) =>
      COURSES_WITH_ORIGIN_BADGE.includes(row.original.originType) && (
        <Badge variant="secondaryWithOutline" className="w-max">
          {t("adminCourseView.sharedCourse.badgeExported")}
        </Badge>
      ),
  };

  const createdAtColumn: ColumnDef<CoursesTableCourse> = {
    accessorKey: "createdAt",
    header: ({ column }) => (
      <SortButton<CoursesTableCourse> column={column}>
        {t("adminCoursesView.field.createdAt")}
      </SortButton>
    ),
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-neutral-800">
        {row.original.createdAt && format(new Date(row.original.createdAt), "PP")}
      </span>
    ),
  };

  const actionsColumn: ColumnDef<CoursesTableCourse> = {
    id: "actions",
    header: "",
    cell: ({ row }) => (
      <CourseBulkActions
        selectedCourseIds={[row.original.id]}
        selectedArchivedStates={[row.original.isArchived ?? false]}
        categories={categories}
        onBulkActionComplete={() => undefined}
        onDuplicateCourse={onDuplicateCourse}
        rowAction
        triggerTestId={COURSES_PAGE_HANDLES.rowActionsTrigger(row.original.id)}
      />
    ),
    enableSorting: false,
  };

  return [
    selectColumn,
    buildTitleColumn(t),
    { accessorKey: "category" },
    buildAuthorColumn(t),
    buildCourseTypeColumn(t),
    statusColumn,
    sharedCourseColumn,
    buildEnrolledColumn(t),
    createdAtColumn,
    actionsColumn,
  ];
};

/** Managers get selection, status and row actions; learners get a read-only course list. */
export const getCoursesTableColumns = (
  options: CoursesTableColumnsOptions,
): ColumnDef<CoursesTableCourse>[] => {
  if (options.canManageCourses) return buildManagementColumns(options);

  const { t } = options;

  return [
    buildTitleColumn(t),
    { accessorKey: "category" },
    buildAuthorColumn(t),
    buildCourseTypeColumn(t),
  ];
};
