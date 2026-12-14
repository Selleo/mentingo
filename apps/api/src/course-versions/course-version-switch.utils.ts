import { match } from "ts-pattern";

import { LESSON_VERSION_CHANGE_STATUSES } from "./comparison/course-version-comparison.constants";

import type { LessonVersionChangeStatus } from "./comparison/course-version-comparison.types";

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
