import { useParams } from "@remix-run/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useChangeLessonDisplayOrder } from "~/api/mutations/admin/changeLessonDisplayOrder";
import { sameItemKeyOf } from "~/api/utils/courseDraftHandoff";
import { Icon } from "~/components/Icon";
import { SortableList } from "~/components/SortableList/SortableList";
import { useLeaveModal } from "~/context/LeaveModalContext";
import { getContentTypeByLessonType } from "~/modules/Admin/EditCourse/CourseLessons/components/courseLessonContentType.utils";
import LessonCard from "~/modules/Admin/EditCourse/CourseLessons/components/LessonCard";

import { CURRICULUM_HANDLES } from "../../../../../../e2e/data/curriculum/handles";

import type { Sortable } from "~/components/SortableList/SortableList";
import type { Chapter, Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";
import type { CurriculumReviewDecorations } from "~/modules/CourseAuthoring/review/curriculumReview.types";

type LessonCardListProps = {
  setSelectedLesson: (lesson: Lesson) => void;
  setContentTypeToDisplay: (contentType: string) => void;
  setSelectedChapter?: (chapter: Chapter | null) => void;
  chapter?: Chapter;
  baseLanguageChapter?: Chapter;
  lessons: Sortable<Lesson>[];
  selectedLesson: Lesson | null;
  isCourseGenerationLocked: boolean;
  isReadOnlyPreview?: boolean;
  onPreviewLessonSelect?: (chapter: Chapter, lesson: Lesson) => void;
  isPreviewLessonReady?: (lesson: Lesson) => boolean;
  review?: CurriculumReviewDecorations;
};

export const LessonCardList = ({
  lessons,
  setSelectedLesson,
  setContentTypeToDisplay,
  setSelectedChapter,
  chapter,
  baseLanguageChapter,
  selectedLesson,
  isCourseGenerationLocked,
  isReadOnlyPreview,
  onPreviewLessonSelect,
  isPreviewLessonReady,
  review,
}: LessonCardListProps) => {
  const { id: courseId } = useParams();
  const { mutate: changeLessonDisplayOrder } = useChangeLessonDisplayOrder();
  const { openLeaveModal, isCurrentFormDirty, setIsLeavingContent } = useLeaveModal();
  const [pendingLesson, setPendingLesson] = useState<Lesson | null>(null);
  const [orderedLessons, setOrderedLessons] = useState(lessons);

  useEffect(() => setOrderedLessons(lessons), [lessons]);
  const { t } = useTranslation();

  const onClickLessonCard = useCallback(
    (lesson: Lesson) => {
      if (isCourseGenerationLocked && !isReadOnlyPreview) return;

      if (isReadOnlyPreview) {
        if (!isPreviewLessonReady?.(lesson)) return;
        if (chapter) {
          setSelectedChapter?.(chapter);
          onPreviewLessonSelect?.(chapter, lesson);
        }
        setSelectedLesson(lesson);
        return;
      }

      if (isCurrentFormDirty) {
        setPendingLesson(lesson);
        setIsLeavingContent(true);
        openLeaveModal();
        return;
      }

      if (setSelectedChapter && chapter) {
        setSelectedChapter(chapter);
      }

      setSelectedLesson(lesson);
      setContentTypeToDisplay(getContentTypeByLessonType(lesson.type));
    },
    [
      isCurrentFormDirty,
      setContentTypeToDisplay,
      setSelectedLesson,
      setSelectedChapter,
      chapter,
      openLeaveModal,
      setIsLeavingContent,
      isCourseGenerationLocked,
      isReadOnlyPreview,
      onPreviewLessonSelect,
      isPreviewLessonReady,
    ],
  );

  const handleOrderChange = useCallback(
    (updatedItems: Sortable<Lesson>[], newChapterPosition: number, newDisplayOrder: number) => {
      if (isCourseGenerationLocked || !courseId) return;

      setOrderedLessons(updatedItems);
      changeLessonDisplayOrder({
        courseId,
        lesson: {
          lessonId: updatedItems[newChapterPosition].sortableId,
          displayOrder: newDisplayOrder,
        },
      });
    },
    [courseId, changeLessonDisplayOrder, isCourseGenerationLocked],
  );

  useEffect(() => {
    if (!isCurrentFormDirty && pendingLesson) {
      onClickLessonCard(pendingLesson);
      setPendingLesson(null);
      setIsLeavingContent(false);
    }
  }, [isCurrentFormDirty, pendingLesson, onClickLessonCard, setIsLeavingContent]);

  if (!lessons.length) {
    return <div className="ml-9">{t("adminCoursesView.other.noLessons")}</div>;
  }

  return (
    <SortableList
      items={orderedLessons}
      getItemKey={sameItemKeyOf}
      onChange={handleOrderChange}
      className="mt-4 grid grid-cols-1 gap-4"
      renderItem={(item) => (
        <SortableList.Item id={item.sortableId}>
          <LessonCard
            key={item.sortableId}
            item={item}
            baseLanguageLesson={baseLanguageChapter?.lessons.find(({ id }) => id === item.id)}
            onClickLessonCard={onClickLessonCard}
            selectedLesson={selectedLesson}
            isCourseGenerationLocked={isCourseGenerationLocked}
            isReadOnlyPreview={isReadOnlyPreview}
            isPreviewLessonReady={isPreviewLessonReady?.(item)}
            reviewMarker={review?.lesson(item.id)}
            dragTrigger={
              isReadOnlyPreview ? (
                <span className="size-6 shrink-0" aria-hidden="true" />
              ) : (
                <SortableList.DragHandle>
                  <Icon
                    data-testid={CURRICULUM_HANDLES.lessonDragHandle(item.id)}
                    name="DragAndDropIcon"
                    className="cursor-move"
                  />
                </SortableList.DragHandle>
              )
            }
          />
        </SortableList.Item>
      )}
    />
  );
};
