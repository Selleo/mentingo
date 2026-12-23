import { LESSON_VERSION_CHANGE_STATUSES } from "@repo/shared";
import { match } from "ts-pattern";

import type { LessonVersionChangeStatus } from "./comparison/course-version-comparison.types";
import type {
  LessonMediaFile,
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

const isSameFile = (first: LessonMediaFile, second: LessonMediaFile) =>
  first.reference === second.reference && first.contentType === second.contentType;

/**
 * Media progress as it is stored on the learner's new run. Versions share resources, so a video or
 * recording is found in the new lesson by its resource; one the lesson no longer has is left out.
 * Versions made before resources were shared hold their own copy, which is found by its file when
 * only one attachment on each side can be meant.
 */
export const moveMediaProgressToRun = <Progress extends LessonMediaProgress>(
  progressRows: LessonMediaProgressOfResource<Progress>[],
  { newRunId, newLessonIdBySourceLessonId, newLessonLinks }: MediaProgressDestination,
) => {
  const findSharedLink = ({ progress, resourceId }: LessonMediaProgressOfResource<Progress>) =>
    newLessonLinks.find(
      (link) =>
        link.lessonId === newLessonIdBySourceLessonId.get(progress.lessonId) &&
        link.resourceId === resourceId,
    );

  const findCopiedLink = (media: LessonMediaProgressOfResource<Progress>) => {
    const newLessonId = newLessonIdBySourceLessonId.get(media.progress.lessonId);
    const sameFileLinks = newLessonLinks.filter(
      (link) => link.lessonId === newLessonId && isSameFile(link, media),
    );
    const sameFileProgress = progressRows.filter(
      (other) => other.progress.lessonId === media.progress.lessonId && isSameFile(other, media),
    );

    return sameFileLinks.length === 1 && sameFileProgress.length === 1
      ? sameFileLinks[0]
      : undefined;
  };

  return progressRows.flatMap((media) => {
    const {
      id: _id,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      ...progressValues
    } = media.progress;
    const newLessonLink = findSharedLink(media) ?? findCopiedLink(media);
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
};
