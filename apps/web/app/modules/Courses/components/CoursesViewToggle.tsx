import { PERMISSIONS } from "@repo/shared";
import { BookOpen, Folder, Route } from "lucide-react";
import { useTranslation } from "react-i18next";

import { categoriesQueryOptions } from "~/api/queries/useCategories";
import { coursesTableQueryOptions } from "~/api/queries/useCoursesTable";
import { useCoursesTableTotal } from "~/api/queries/useCoursesTableTotal";
import { useLearningPaths } from "~/api/queries/useLearningPaths";
import { queryClient } from "~/api/queryClient";
import { ViewSwitch, type ViewSwitchOption } from "~/components/ViewSwitch/ViewSwitch";
import { usePermissions } from "~/hooks/usePermissions";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { COURSES_VIEW_TOGGLE_HANDLES } from "../../../../e2e/data/courses/handles";
import { COURSES_TABLE_DEFAULT_PARAMS } from "../CoursesTable/coursesTable.constants";
import { loadCoursesTableView } from "../CoursesTable/loadCoursesTableView";
import { useCoursesViews } from "../hooks/useCoursesViews";
import { COURSES_VIEW_TOGGLE_MORPH_NAME } from "../utils/coursesMorph";
import {
  COURSES_CATALOGUE_PATH,
  COURSES_TABLE_PATH,
  COURSES_VIEWS,
  LEARNING_PATHS_PATH,
  type CoursesView,
} from "../utils/coursesView";

/** The catalogue has no page header, so its switch and create button form the top row instead. */
export const COURSES_CATALOGUE_TOP_ROW_CLASS_NAME =
  "flex items-center justify-between gap-mds-12 px-4 pb-mds-16 pt-4 md:px-6 3xl:px-8 3xl:pt-6";

type CoursesViewToggleProps = { active: CoursesView };

/**
 * Switches between the course catalogue, the courses table and development paths, which share one
 * entry in the menu.
 */
export function CoursesViewToggle({ active }: CoursesViewToggleProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const views = useCoursesViews();
  const { hasAccess: canManageCourses } = usePermissions({
    required: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN],
  });

  const { data: tableCourseCount } = useCoursesTableTotal(
    { ...COURSES_TABLE_DEFAULT_PARAMS, language },
    { enabled: views.includes(COURSES_VIEWS.TABLE) },
  );
  const { data: learningPaths } = useLearningPaths(
    { page: 1, perPage: 1, language },
    { enabled: views.includes(COURSES_VIEWS.PATHS) },
  );

  // The transition snapshots the table once navigation commits, so its code and data must be ready.
  const prefetchTableView = () => {
    void loadCoursesTableView();
    void queryClient.prefetchQuery(
      coursesTableQueryOptions({ ...COURSES_TABLE_DEFAULT_PARAMS, language }),
    );
    void queryClient.prefetchQuery(categoriesQueryOptions({ language }));
  };

  const options: ViewSwitchOption<CoursesView>[] = [
    {
      view: COURSES_VIEWS.CATALOGUE,
      path: COURSES_CATALOGUE_PATH,
      label: t("coursesViewToggle.catalogue"),
      Icon: BookOpen,
    },
    {
      view: COURSES_VIEWS.TABLE,
      path: COURSES_TABLE_PATH,
      label: canManageCourses ? t("coursesViewToggle.table") : t("coursesViewToggle.list"),
      Icon: Folder,
      count: tableCourseCount,
      onIntent: prefetchTableView,
    },
    {
      view: COURSES_VIEWS.PATHS,
      path: LEARNING_PATHS_PATH,
      label: t("coursesViewToggle.paths"),
      Icon: Route,
      count: learningPaths?.pagination.totalItems,
    },
  ];

  return (
    <ViewSwitch
      label={t("coursesViewToggle.label")}
      active={active}
      options={options
        .filter(({ view }) => view === active || views.includes(view))
        .map((option) => ({ ...option, testId: COURSES_VIEW_TOGGLE_HANDLES.option(option.view) }))}
      transitionName={COURSES_VIEW_TOGGLE_MORPH_NAME}
      testId={COURSES_VIEW_TOGGLE_HANDLES.TOGGLE}
    />
  );
}
