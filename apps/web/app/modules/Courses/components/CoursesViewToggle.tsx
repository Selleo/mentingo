import { Link } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { BookOpen, Folder } from "lucide-react";
import { useTranslation } from "react-i18next";

import { categoriesQueryOptions } from "~/api/queries/useCategories";
import { coursesTableQueryOptions } from "~/api/queries/useCoursesTable";
import { useCoursesTableTotal } from "~/api/queries/useCoursesTableTotal";
import { queryClient } from "~/api/queryClient";
import {
  getSegmentedControlItemClassName,
  SegmentedControlCount,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { COURSES_VIEW_TOGGLE_HANDLES } from "../../../../e2e/data/courses/handles";
import { COURSES_TABLE_DEFAULT_PARAMS } from "../CoursesTable/coursesTable.constants";
import { loadCoursesTableView } from "../CoursesTable/loadCoursesTableView";
import { COURSES_VIEW_TOGGLE_MORPH_NAME } from "../utils/coursesMorph";
import {
  COURSES_CATALOGUE_PATH,
  COURSES_TABLE_PATH,
  COURSES_VIEWS,
  type CoursesView,
} from "../utils/coursesView";

import type { LucideIcon } from "lucide-react";

/**
 * Pins the catalogue's toggle and create button where the table view's page header puts them
 * (PageWrapper padding: pt-4 px-4 md:px-6, 3xl:pt-6 3xl:px-8), so only the page content swaps.
 */
export const COURSES_VIEW_TOGGLE_CORNER_CLASS_NAME =
  "absolute right-4 top-4 z-30 md:right-6 3xl:right-8 3xl:top-6";

/** Groups the toggle with the create button the same way in both views, so neither moves on switch. */
export const COURSES_VIEW_ACTIONS_CLASS_NAME = "flex items-center gap-mds-12";

type CoursesViewToggleProps = {
  active: CoursesView;
  className?: string;
};

type CoursesViewOption = {
  view: CoursesView;
  path: string;
  label: string;
  Icon: LucideIcon;
  count?: number;
  onIntent?: () => void;
};

const MORPH_STYLE = { viewTransitionName: COURSES_VIEW_TOGGLE_MORPH_NAME };

/**
 * Switches the courses page between catalogue and table through the `view` URL param. The switch
 * runs as a view transition: the toggle stays put while the page content cross-fades.
 */
export function CoursesViewToggle({ active, className }: CoursesViewToggleProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { hasAccess: canManageCourses } = usePermissions({
    required: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN],
  });

  const { data: tableCourseCount } = useCoursesTableTotal({
    ...COURSES_TABLE_DEFAULT_PARAMS,
    language,
  });

  // The transition snapshots the table once navigation commits, so its code and data must be ready.
  const prefetchTableView = () => {
    void loadCoursesTableView();
    void queryClient.prefetchQuery(
      coursesTableQueryOptions({ ...COURSES_TABLE_DEFAULT_PARAMS, language }),
    );
    void queryClient.prefetchQuery(categoriesQueryOptions({ language }));
  };

  const viewOptions: CoursesViewOption[] = [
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
  ];

  return (
    <nav
      aria-label={t("coursesViewToggle.label")}
      style={MORPH_STYLE}
      data-testid={COURSES_VIEW_TOGGLE_HANDLES.TOGGLE}
      className={cn(segmentedControlClassName, "shadow-sm", className)}
    >
      {viewOptions.map(({ view, path, label, Icon, count, onIntent }) => {
        const isActive = view === active;
        const optionClassName = getSegmentedControlItemClassName(isActive);
        const optionContent = (
          <>
            <Icon aria-hidden />
            <span className="sr-only sm:not-sr-only">{label}</span>
            {count !== undefined && <SegmentedControlCount>{count}</SegmentedControlCount>}
          </>
        );

        if (isActive) {
          return (
            <span
              key={view}
              aria-current="page"
              className={optionClassName}
              data-testid={COURSES_VIEW_TOGGLE_HANDLES.option(view)}
            >
              {optionContent}
            </span>
          );
        }

        return (
          <Link
            key={view}
            to={path}
            viewTransition
            onMouseEnter={onIntent}
            onFocus={onIntent}
            onTouchStart={onIntent}
            className={optionClassName}
            data-testid={COURSES_VIEW_TOGGLE_HANDLES.option(view)}
          >
            {optionContent}
          </Link>
        );
      })}
    </nav>
  );
}
