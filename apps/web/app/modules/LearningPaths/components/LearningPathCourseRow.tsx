import { Link } from "@remix-run/react";
import { Check, GripVertical, Lock, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import DefaultPhotoCourse from "~/assets/svgs/default-photo-course.svg";
import { SortableList } from "~/components/SortableList/SortableList";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "~/components/ui/hover-card";
import { cn } from "~/lib/utils";

import { LEARNING_PATH_TRAIL_HANDLES } from "../../../../e2e/data/learning-paths/handles";
import { PATH_COURSE_STATES } from "../utils/learningPathCourses";

import { LearningPathCoursePreviewCard } from "./LearningPathCoursePreviewCard";

import type { LearningPathCoursePreview } from "./learningPaths.types";
import type { PathCourseState } from "../utils/learningPathCourses";

const COURSE_PREVIEW_OPEN_DELAY_MS = 400;
const COURSE_PREVIEW_CLOSE_DELAY_MS = 100;

const controlClassName =
  "grid size-7 shrink-0 place-items-center rounded-mds-pill text-mds-text-muted transition-colors hover:bg-mds-bg-subtle hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";

type LearningPathCourseRowProps = {
  course: LearningPathCoursePreview;
  position: number;
  state: PathCourseState;
  isCurrent: boolean;
  canOpenCourse: boolean;
  canManage: boolean;
  isPending: boolean;
  onRemoveCourse: (courseId: string) => Promise<void>;
};

export function LearningPathCourseRow({
  course,
  position,
  state,
  isCurrent,
  canOpenCourse,
  canManage,
  isPending,
  onRemoveCourse,
}: LearningPathCourseRowProps) {
  const { t } = useTranslation();

  const title = course.title || t("adminLearningPathsView.courses.unknownCourse");
  const isLocked = state === PATH_COURSE_STATES.LOCKED;
  const isOpenable = canOpenCourse && !isLocked;
  const stateLabel =
    state === PATH_COURSE_STATES.NEUTRAL ? undefined : t(`learningPathsView.courseState.${state}`);

  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
          match(state)
            .with(PATH_COURSE_STATES.COMPLETED, () => "bg-primary-700 text-white")
            .with(PATH_COURSE_STATES.LOCKED, () => "bg-mds-bg-subtle text-mds-text-muted")
            .otherwise(() => "bg-primary-100 text-primary-700"),
          { "ring-2 ring-primary-700": isCurrent },
        )}
      >
        {match(state)
          .with(PATH_COURSE_STATES.COMPLETED, () => <Check className="size-3.5" strokeWidth={3} />)
          .with(PATH_COURSE_STATES.LOCKED, () => <Lock className="size-3" />)
          .otherwise(() => position)}
      </span>
      <HoverCard
        openDelay={COURSE_PREVIEW_OPEN_DELAY_MS}
        closeDelay={COURSE_PREVIEW_CLOSE_DELAY_MS}
      >
        <HoverCardTrigger asChild>
          <img
            data-testid={LEARNING_PATH_TRAIL_HANDLES.thumbnail(course.courseId)}
            src={course.thumbnailUrl || DefaultPhotoCourse}
            alt=""
            className={cn("h-9 w-14 shrink-0 rounded-md bg-mds-bg-subtle object-cover", {
              "opacity-50 grayscale": isLocked,
            })}
            onError={(event) => {
              event.currentTarget.src = DefaultPhotoCourse;
            }}
          />
        </HoverCardTrigger>
        <HoverCardContent side="right" sideOffset={16} collisionPadding={16} className="w-[300px]">
          <LearningPathCoursePreviewCard
            course={course}
            title={title}
            stateLabel={stateLabel}
            isOpenable={isOpenable}
          />
        </HoverCardContent>
      </HoverCard>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn("line-clamp-2 text-sm font-semibold leading-5 text-mds-text", {
            "text-mds-text-muted": isLocked,
            "group-hover:text-primary-700": isOpenable,
          })}
        >
          {title}
        </span>
        <span className="flex flex-wrap gap-x-mds-8 text-xs text-mds-text-muted">
          {!!course.courseChapterCount && (
            <span>
              {t("adminLearningPathsView.courses.chapter", { count: course.courseChapterCount })}
            </span>
          )}
          {stateLabel && <span>{stateLabel}</span>}
        </span>
      </span>
    </>
  );
  const contentClassName = "group flex min-w-0 flex-1 items-center gap-mds-12 rounded-md py-mds-4";

  return (
    <div
      className="flex items-center gap-mds-4 bg-mds-bg-surface"
      data-testid={LEARNING_PATH_TRAIL_HANDLES.stop(course.courseId)}
      data-status={state}
      data-current={isCurrent}
      data-openable={isOpenable}
    >
      {isOpenable ? (
        <Link
          to={`/course/${course.courseId}`}
          className={cn(
            contentClassName,
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
          )}
        >
          {content}
        </Link>
      ) : (
        <div
          className={contentClassName}
          title={isLocked ? t("learningPathsView.courseState.lockedDescription") : undefined}
        >
          {content}
        </div>
      )}

      {canManage && (
        <div className="flex shrink-0">
          <SortableList.DragHandle
            className={cn(controlClassName, "cursor-grab active:cursor-grabbing")}
            aria-label={t("adminLearningPathsView.courses.drag")}
            data-testid={LEARNING_PATH_TRAIL_HANDLES.dragHandle(course.courseId)}
          >
            <GripVertical className="size-4" aria-hidden />
          </SortableList.DragHandle>
          <button
            type="button"
            disabled={isPending}
            onClick={() => void onRemoveCourse(course.courseId)}
            className={cn(controlClassName, "hover:text-error-700 disabled:opacity-50")}
            aria-label={t("adminLearningPathsView.courses.delete")}
            data-testid={LEARNING_PATH_TRAIL_HANDLES.removeButton(course.courseId)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
