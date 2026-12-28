import { useMutation } from "@tanstack/react-query";
import { isAxiosError } from "axios";

import { ApiClient } from "~/api/api-client";
import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { courseDraftChangesQueryOptions } from "~/api/queries/admin/useCourseDraftChanges";
import { courseVersionOverviewQueryOptions } from "~/api/queries/admin/useCourseVersionOverview";
import { getCourseQueryKey } from "~/api/queries/useCourse";
import {
  inlineLessonKey,
  isInlineLessonUnavailable,
  readInlineLesson,
  type InlineLesson,
} from "~/api/queries/useInlineLesson";
import { queryClient } from "~/api/queryClient";
import { draftIdReplacer } from "~/api/utils/courseDraftHandoff";
import { isDraftRequiredError } from "~/api/utils/courseDraftRequests";

import type { EditableDocumentOptions } from "~/modules/Editing/editableDocument";

type InlineSave = EditableDocumentOptions<InlineLesson>["save"];

export const sameEditingTarget = (base: InlineLesson, next: InlineLesson) =>
  base.courseId === next.courseId &&
  base.id === next.id &&
  base.language === next.language &&
  base.courseVersionId === next.courseVersionId &&
  base.versionMinor === next.versionMinor;

// A draft is a new document with its own revision. Map resource references in
// both the original snapshot and the latest local edits before reconciling.
async function enterDraft(base: InlineLesson): ReturnType<InlineSave> {
  if (base.versionMinor === null) return { kind: "invalidated" };
  const {
    data: { data: draft },
  } = await ApiClient.api.courseVersionControllerStartCourseDraft(base.courseId, {
    expectedVersionId: base.courseVersionId,
    expectedVersionMinor: base.versionMinor,
  });
  const ids = new Map(draft.copiedIds.map(({ publishedId, draftId }) => [publishedId, draftId]));
  const draftId = ids.get(base.id);
  if (
    draft.courseId !== base.courseId ||
    !draftId ||
    !draft.draft ||
    draft.currentVersion.id !== base.courseVersionId ||
    draft.currentVersion.minor !== base.versionMinor
  )
    return { kind: "invalidated" };
  const document = await readInlineLesson(draftId, base.language);
  if (
    document.courseId !== base.courseId ||
    document.language !== base.language ||
    document.id !== draftId ||
    document.courseVersionId !== draft.draft.id ||
    document.versionMinor !== null
  )
    return { kind: "invalidated" };
  const replace = draftIdReplacer(ids);
  return {
    kind: "changed",
    document,
    remap: (value) => ({
      ...document,
      title: value.title,
      description: String(replace(value.description)),
    }),
  };
}

const writeInlineLesson: InlineSave = async (base, changes) => {
  try {
    const response = await ApiClient.api.lessonControllerSaveInlineLesson(base.id, {
      courseVersionId: base.courseVersionId,
      versionMinor: base.versionMinor,
      language: base.language,
      expectedRevision: base.revision,
      title: changes.title,
      description: changes.description,
    });
    const document = response.data.data;
    if (!sameEditingTarget(base, document) || document.revision < base.revision)
      return { kind: "invalidated" };
    return { kind: "saved", document };
  } catch (error) {
    if (!isAxiosError(error) || error.response?.status !== 409) throw error;
    if (isDraftRequiredError(error)) return enterDraft(base);
    if (error.response.data?.message !== "studentLessonView.inline.conflict")
      return { kind: "invalidated" };
    const document = await readInlineLesson(base.id, base.language);
    if (!sameEditingTarget(base, document)) return { kind: "invalidated" };
    return { kind: "changed", document };
  }
};

// Permission, language or version changes can also happen between the failed
// PATCH and its conflict read, or during a request to start a draft.
export const saveInlineLesson: InlineSave = async (base, changes) => {
  try {
    return await writeInlineLesson(base, changes);
  } catch (error) {
    if (isInlineLessonUnavailable(error)) return { kind: "invalidated" };
    throw error;
  }
};

export function useSaveInlineLesson(routeId: string, userId: string, courseSlug: string) {
  return useMutation({
    mutationFn: ({ base, changes }: { base: InlineLesson; changes: Partial<InlineLesson> }) =>
      saveInlineLesson(base, changes),
    networkMode: "always",
    retry: (count, error) =>
      count < 2 && isAxiosError(error) && (!error.response || error.response.status >= 500),
    onSuccess: (result) => {
      if (result.kind === "invalidated") return;
      const { document } = result;
      queryClient.setQueryData(inlineLessonKey(routeId, document.language, userId), document);
      // Mark other views stale without remounting an active learner route mid-keystroke.
      for (const queryKey of [
        [COURSE_QUERY_KEY, { id: document.courseId }],
        getCourseQueryKey(document.courseId),
        getCourseQueryKey(courseSlug),
        courseVersionOverviewQueryOptions(document.courseId).queryKey,
        courseDraftChangesQueryOptions(document.courseId).queryKey,
        ["lesson", routeId],
        ...(document.id === routeId ? [] : [["lesson", document.id]]),
      ]) {
        void queryClient.invalidateQueries({ queryKey, refetchType: "none" });
      }
    },
  });
}
