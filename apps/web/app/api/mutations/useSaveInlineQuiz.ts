import { useMutation } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { isEqual } from "lodash-es";

import { toQuizContent, toQuizForm } from "~/modules/Courses/Lesson/quizAuthoring";
import { SAVE_RESULT_KIND, type SaveResult } from "~/modules/Editing/editableDocument.types";

import { ApiClient } from "../api-client";
import { isInlineLessonUnavailable } from "../queries/useInlineLesson";
import { readLessonTarget, type LessonAuthoringTarget } from "../queries/useLessonAuthoring";
import { isDraftRequiredError } from "../utils/courseDraftRequests";
import {
  invalidateLessonViews,
  prepareLessonWrite,
  type LessonWrite,
} from "../utils/lessonAuthoring";

import type { QuizLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/validators/quizLessonFormSchema";

export type QuizDocument = {
  target: LessonAuthoringTarget;
  title: string;
  body: Omit<QuizLessonFormValues, "title">;
  uploading: boolean;
};

export function quizDocument(target: LessonAuthoringTarget): QuizDocument {
  const { title, ...body } = toQuizForm(target.lesson);
  return { target, title, body, uploading: false };
}

// The read model gets new signed URLs on every request. Only the stored key
// belongs to a question's identity. Never treat a URL refresh as an edit.
// A field left out equals one set to undefined, as both are sent the same way.
const storedFields = (value: unknown) => {
  if (value === undefined) return undefined;
  return JSON.parse(
    JSON.stringify(value, (key, field) => (key === "photoS3SingedUrl" ? undefined : field)),
  );
};

export const equalQuizFields = (left: unknown, right: unknown) =>
  isEqual(storedFields(left), storedFields(right));

export async function readCurrentQuiz(target: LessonAuthoringTarget) {
  const { courseId, chapterId, lessonId, type, language, writeGuard } = target;
  try {
    const next = await readLessonTarget({ courseId, chapterId, lessonId, type, language });
    if (
      writeGuard.courseVersionId !== next.writeGuard.courseVersionId ||
      writeGuard.versionMinor !== next.writeGuard.versionMinor
    )
      return null;
    return quizDocument(next);
  } catch (error) {
    if (unavailable(error)) return null;
    throw error;
  }
}

function unavailable(error: unknown) {
  return (
    isInlineLessonUnavailable(error) ||
    (error instanceof Error && error.message === "studentLessonView.inline.versionChanged")
  );
}

type SaveQuiz = { base: QuizDocument; changes: Partial<QuizDocument> };

// Reconcile against the real copy, including a draft another author has
// already changed. Remap pending edits as well as the saved base.
const movedToDraft = ({ remap, ...write }: LessonWrite) => ({
  kind: SAVE_RESULT_KIND.CHANGED,
  document: quizDocument(write),
  remap: (value: QuizDocument) => ({ ...value, target: write, body: remap(value.body) }),
});

async function writeInlineQuiz(
  slug: string,
  { base, changes }: SaveQuiz,
): Promise<SaveResult<QuizDocument>> {
  const { target } = base;
  try {
    const prepared = await prepareLessonWrite(target, { rebase: true });
    if (!prepared.lessonId) return { kind: SAVE_RESULT_KIND.INVALIDATED };
    if (prepared.lessonId !== target.lessonId) return movedToDraft(prepared);
    const { remap: _remap, ...write } = prepared;
    const value = { ...base, ...changes };
    const {
      data: { data: result },
    } = await ApiClient.api.lessonControllerBetaUpdateQuizLesson(
      {
        ...toQuizContent({ ...value.body, title: value.title }),
        language: write.language,
        writeGuard: write.writeGuard,
      },
      { id: prepared.lessonId },
    );

    invalidateLessonViews(write.courseId, slug, write.lessonId);
    return {
      kind: SAVE_RESULT_KIND.SAVED,
      document: {
        ...value,
        target: {
          ...write,
          writeGuard: { ...write.writeGuard, expectedRevision: result.revision },
        },
      },
    };
  } catch (error) {
    if (isDraftRequiredError(error)) {
      // A learner started the course after the check above.
      const prepared = await prepareLessonWrite(target, { rebase: true });
      if (prepared.lessonId && prepared.lessonId !== target.lessonId) return movedToDraft(prepared);
    }
    if (isAxiosError(error) && error.response?.status === 409) {
      const latest = await readCurrentQuiz(target);
      if (
        latest &&
        latest.target.writeGuard.expectedRevision !== target.writeGuard.expectedRevision
      )
        return { kind: SAVE_RESULT_KIND.CHANGED, document: latest };
    }
    throw error;
  }
}

export const saveInlineQuiz: typeof writeInlineQuiz = async (slug, input) => {
  try {
    return await writeInlineQuiz(slug, input);
  } catch (error) {
    if (unavailable(error)) return { kind: SAVE_RESULT_KIND.INVALIDATED };
    throw error;
  }
};

export function useSaveInlineQuiz(slug: string) {
  return useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: (input: SaveQuiz) => saveInlineQuiz(slug, input),
  });
}
