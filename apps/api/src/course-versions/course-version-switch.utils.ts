import { LESSON_VERSION_CHANGE_STATUSES } from "@repo/shared";
import { match } from "ts-pattern";

import type { LessonVersionChangeStatus } from "./comparison/course-version-comparison.types";
import type {
  LessonMediaProgress,
  LessonMediaProgressOfResource,
  MediaProgressDestination,
} from "./course-version.types";

/**
 * Whether a learner moving to another version has to complete a lesson again. A moved lesson keeps
 * its progress, except in courses that unlock lessons in sequence, where its place decides what
 * the learner may open.
 */
export const isRedoRequiredOnSwitch = (
  status: LessonVersionChangeStatus,
  { lessonSequenceEnabled }: { lessonSequenceEnabled: boolean },
) =>
  match(status)
    .with(
      LESSON_VERSION_CHANGE_STATUSES.ADDED,
      LESSON_VERSION_CHANGE_STATUSES.WORDING,
      LESSON_VERSION_CHANGE_STATUSES.STRUCTURAL,
      () => true,
    )
    .with(LESSON_VERSION_CHANGE_STATUSES.MOVED, () => lessonSequenceEnabled)
    .with(
      LESSON_VERSION_CHANGE_STATUSES.IDENTICAL,
      LESSON_VERSION_CHANGE_STATUSES.REMOVED,
      () => false,
    )
    .exhaustive();

/**
 * Media progress as it is stored on the learner's new run. Versions share resources, so a video or
 * recording is found in the new lesson by its resource; one the lesson no longer has is left out.
 */
export const moveMediaProgressToRun = <Progress extends LessonMediaProgress>(
  progressRows: LessonMediaProgressOfResource<Progress>[],
  { newRunId, newLessonIdBySourceLessonId, newLessonLinks }: MediaProgressDestination,
) =>
  progressRows.flatMap(({ progress, resourceId }) => {
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...progressValues } = progress;
    const newLessonId = newLessonIdBySourceLessonId.get(progress.lessonId);
    const newLessonLink = newLessonLinks.find(
      (link) => link.lessonId === newLessonId && link.resourceId === resourceId,
    );
    if (!newLessonLink) return [];

    return [
      {
        ...progressValues,
        lessonId: newLessonLink.lessonId,
        resourceEntityId: newLessonLink.resourceEntityId,
        learningStateId: newRunId,
      },
    ];
  });
