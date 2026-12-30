import { isEqual } from "lodash-es";

import { ApiClient } from "../api-client";
import { COURSE_QUERY_KEY } from "../queries/admin/useBetaCourse";
import { COURSE_STUDENTS_PROGRESS_QUERY_KEY } from "../queries/admin/useCourseStudentsProgress";
import {
  COURSE_VERSIONS_QUERY_KEY,
  refreshCourseVersionOverview,
} from "../queries/admin/useCourseVersionOverview";
import { getCourseQueryKey } from "../queries/useCourse";
import { INLINE_LESSON_QUERY_KEY } from "../queries/useInlineLesson";
import {
  LESSON_AUTHORING_QUERY_KEY,
  readLessonTarget,
  type LessonAuthoringTarget,
} from "../queries/useLessonAuthoring";
import { queryClient } from "../queryClient";

import { draftIdReplacer } from "./courseDraftHandoff";

import type { Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

export type LessonWrite = LessonAuthoringTarget & {
  remap: <Value>(value: Value) => Value;
};

const invalidated = () => new Error("studentLessonView.inline.versionChanged");

// Compare the parts an editor can overwrite, excluding expiring signed URLs,
// timestamps and bookkeeping. The new copy has its own revision counter.
const editableFields = (lesson: Lesson | null) => {
  if (!lesson) return null;
  // The copied settings row has its own id, which the draft's id map does not include.
  const { id: _id, lessonId: _lessonId, ...aiMentor } = lesson.aiMentor ?? {};

  return {
    title: lesson.title,
    description: lesson.description,
    thresholdScore: lesson.thresholdScore,
    attemptsLimit: lesson.attemptsLimit,
    quizCooldownInHours: lesson.quizCooldownInHours,
    timeLimitMinutes: lesson.timeLimitMinutes,
    feedbackMode: lesson.feedbackMode,
    questionOrderMode: lesson.questionOrderMode,
    answerOptionOrderMode: lesson.answerOptionOrderMode,
    feedbackRanges: lesson.feedbackRanges,
    questions: lesson.questions?.map(({ photoS3SingedUrl: _url, ...question }) => question),
    resources: lesson.lessonResources?.map(({ id, fileUrl, allowFullscreen }) => ({
      id,
      fileUrl,
      allowFullscreen,
    })),
    aiMentor,
    liveTrainingId: lesson.liveTrainingId,
    scormPackageLanguages: lesson.scormPackageLanguages,
  };
};

// Called only on a validated write, never when opening the editor. The API
// rechecks the guard under the version lock even if a learner starts meanwhile.
export async function prepareLessonWrite(
  target: LessonAuthoringTarget,
  { rebase = false } = {},
): Promise<LessonWrite> {
  const { courseId, writeGuard, chapterId, lessonId, type, language } = target;
  const unchanged: LessonWrite = { ...target, remap: (value) => value };
  if (writeGuard.versionMinor === null) return unchanged;

  const {
    data: { data: overview },
  } = await ApiClient.api.courseVersionControllerGetCourseVersionOverview(courseId);
  if (
    overview.courseId !== courseId ||
    overview.currentVersion.id !== writeGuard.courseVersionId ||
    overview.currentVersion.minor !== writeGuard.versionMinor
  )
    throw invalidated();
  if (!overview.draftRequired && !overview.draft) return unchanged;

  const {
    data: { data: draft },
  } = await ApiClient.api.courseVersionControllerStartCourseDraft(courseId, {
    expectedVersionId: writeGuard.courseVersionId,
    expectedVersionMinor: writeGuard.versionMinor,
  });
  void refreshCourseVersionOverview(courseId);
  const ids = new Map(draft.copiedIds.map(({ publishedId, draftId }) => [publishedId, draftId]));
  const nextChapterId = ids.get(chapterId);
  const nextLessonId = lessonId && ids.get(lessonId);
  if (
    !draft.draft ||
    draft.courseId !== courseId ||
    draft.currentVersion.id !== writeGuard.courseVersionId ||
    draft.currentVersion.minor !== writeGuard.versionMinor ||
    !nextChapterId ||
    (lessonId && !nextLessonId)
  )
    throw invalidated();

  const next = await readLessonTarget({
    courseId,
    type,
    language,
    chapterId: nextChapterId,
    lessonId: nextLessonId,
  });
  if (next.writeGuard.courseVersionId !== draft.draft.id || next.writeGuard.versionMinor !== null)
    throw invalidated();

  const replace = draftIdReplacer(ids);
  if (!rebase && !isEqual(replace(editableFields(target.lesson)), editableFields(next.lesson))) {
    throw new Error("studentLessonView.inline.conflict");
  }
  return { ...next, remap: <Value>(value: Value) => replace(value) as Value };
}

/** A reopened editor must not start from the version it had before a publish or discard. */
export function forgetEditedLessons() {
  queryClient.removeQueries({ queryKey: [INLINE_LESSON_QUERY_KEY] });
  queryClient.removeQueries({ queryKey: [LESSON_AUTHORING_QUERY_KEY] });
}

export function invalidateLessonViews(
  courseId: string,
  slug: string,
  ...lessonIds: (string | undefined)[]
) {
  for (const queryKey of [
    [COURSE_QUERY_KEY, { id: courseId }],
    COURSE_STUDENTS_PROGRESS_QUERY_KEY,
    COURSE_VERSIONS_QUERY_KEY,
    getCourseQueryKey(courseId),
    getCourseQueryKey(slug),
    ...Array.from(new Set(lessonIds.filter(Boolean)), (id) => ["lesson", id]),
  ]) {
    void queryClient.invalidateQueries({ queryKey, refetchType: "none" });
  }
}
