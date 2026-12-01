import { cn } from "~/lib/utils";

import { COURSES_VIEW_TOGGLE_MORPH_NAME } from "../utils/coursesMorph";

import { CoursesViewToggle } from "./CoursesViewToggle";
import { CreateCourseButton } from "./CreateCourseButton";

import type { CoursesView } from "../utils/coursesView";

type CoursesViewActionsProps = {
  active: CoursesView;
  canCreateCourse: boolean;
  canOpenCoursesTable: boolean;
  className?: string;
  toggleClassName?: string;
};

/** Both controls share one view-transition name, so they move together when the courses views swap. */
const MORPH_STYLE = { viewTransitionName: COURSES_VIEW_TOGGLE_MORPH_NAME };

/** Groups course creation with the catalogue/table toggle in the same corner of both views. */
export function CoursesViewActions({
  active,
  canCreateCourse,
  canOpenCoursesTable,
  className,
  toggleClassName,
}: CoursesViewActionsProps) {
  if (!canCreateCourse && !canOpenCoursesTable) return null;

  return (
    <div style={MORPH_STYLE} className={cn("flex items-stretch gap-2", className)}>
      {canCreateCourse && <CreateCourseButton />}
      {canOpenCoursesTable && <CoursesViewToggle active={active} className={toggleClassName} />}
    </div>
  );
}
