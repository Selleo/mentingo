import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { SortableList } from "~/components/SortableList/SortableList";
import { Button } from "~/components/ui/button";

import { LEARNING_PATH_TRAIL_HANDLES } from "../../../../e2e/data/learning-paths/handles";
import { findCurrentPathCourse, getPathCourseState } from "../utils/learningPathCourses";

import { LearningPathAddCoursesDialog } from "./LearningPathAddCoursesDialog";
import { LearningPathCourseRow } from "./LearningPathCourseRow";

import type {
  LearningPathCourseOption,
  LearningPathCoursePreview,
  SortableLearningPathCourse,
} from "./learningPaths.types";

const COLLAPSED_COURSE_COUNT = 5;

type LearningPathCourseListProps = {
  courses: LearningPathCoursePreview[];
  availableCourseOptions: LearningPathCourseOption[];
  canManage: boolean;
  canOpenCourses: boolean;
  showProgress: boolean;
  isPending: boolean;
  onAddCourses: (courseIds: string[]) => Promise<void>;
  onReorderCourses: (courseIds: string[]) => Promise<void>;
  onRemoveCourse: (courseId: string) => Promise<void>;
};

const mapToSortableCourses = (courses: LearningPathCoursePreview[]) =>
  courses.map((course) => ({ ...course, sortableId: course.courseId }));

export function LearningPathCourseList({
  courses,
  availableCourseOptions,
  canManage,
  canOpenCourses,
  showProgress,
  isPending,
  onAddCourses,
  onReorderCourses,
  onRemoveCourse,
}: LearningPathCourseListProps) {
  const { t } = useTranslation();

  const [sortableCourses, setSortableCourses] = useState<SortableLearningPathCourse[]>(() =>
    mapToSortableCourses(courses),
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAddingCourses, setIsAddingCourses] = useState(false);

  useEffect(() => {
    setSortableCourses(mapToSortableCourses(courses));
  }, [courses]);

  const currentCourseId = findCurrentPathCourse(courses)?.courseId;
  const visibleCourses = isExpanded
    ? sortableCourses
    : sortableCourses.slice(0, COLLAPSED_COURSE_COUNT);

  const renderCourse = (course: SortableLearningPathCourse, index: number) => (
    <LearningPathCourseRow
      course={course}
      position={index + 1}
      state={getPathCourseState(course, showProgress)}
      isCurrent={showProgress && course.courseId === currentCourseId}
      canOpenCourse={canOpenCourses}
      canManage={canManage}
      isPending={isPending}
      onRemoveCourse={onRemoveCourse}
    />
  );

  const handleReorderCourses = async (reorderedCourses: SortableLearningPathCourse[]) => {
    // Collapsed courses are not in the list that was dragged, but the API needs the full order.
    const nextCourses = [...reorderedCourses, ...sortableCourses.slice(reorderedCourses.length)];
    setSortableCourses(nextCourses);

    try {
      await onReorderCourses(nextCourses.map(({ courseId }) => courseId));
    } catch {
      setSortableCourses(mapToSortableCourses(courses));
    }
  };

  const handleAddCourses = async (courseIds: string[]) => {
    await onAddCourses(courseIds);
    setIsExpanded(true);
  };

  return (
    <div className="flex flex-col gap-mds-8" data-testid={LEARNING_PATH_TRAIL_HANDLES.TRAIL}>
      {canManage ? (
        <SortableList
          items={visibleCourses}
          className="flex flex-col gap-mds-8"
          onChange={(items) => void handleReorderCourses(items)}
          renderItem={(course, index) => (
            <SortableList.Item id={course.sortableId}>
              {renderCourse(course, index)}
            </SortableList.Item>
          )}
        />
      ) : (
        <ol className="flex flex-col gap-mds-8">
          {visibleCourses.map((course, index) => (
            <li key={course.id}>{renderCourse(course, index)}</li>
          ))}
        </ol>
      )}

      {!courses.length && (
        <p className="text-sm text-mds-text-muted">{t("learningPathsView.detail.emptyCourses")}</p>
      )}

      <div className="-mx-mds-8 flex flex-wrap items-center justify-between gap-mds-4">
        {canManage && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-mds-4 px-mds-8 text-primary-700"
            disabled={!availableCourseOptions.length || isPending}
            onClick={() => setIsAddingCourses(true)}
            data-testid={LEARNING_PATH_TRAIL_HANDLES.ADD_COURSE_BUTTON}
          >
            <Plus className="size-4" aria-hidden />
            {t("adminLearningPathsView.courses.add")}
          </Button>
        )}
        {courses.length > COLLAPSED_COURSE_COUNT && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="px-mds-8"
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded((current) => !current)}
          >
            {isExpanded
              ? t("learningPathsView.detail.showFewer")
              : t("learningPathsView.detail.showAll", { total: courses.length })}
          </Button>
        )}
      </div>

      {canManage && (
        <LearningPathAddCoursesDialog
          isOpen={isAddingCourses}
          courseOptions={availableCourseOptions}
          isPending={isPending}
          onClose={() => setIsAddingCourses(false)}
          onAddCourses={handleAddCourses}
        />
      )}
    </div>
  );
}
