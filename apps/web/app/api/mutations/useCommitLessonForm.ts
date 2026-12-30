import { useMutation } from "@tanstack/react-query";

import { invalidateLessonViews, prepareLessonWrite } from "../utils/lessonAuthoring";

import type { LessonAuthoringTarget } from "../queries/useLessonAuthoring";
import type { LessonWrite } from "../utils/lessonAuthoring";

export type LessonCommit = (write: LessonWrite) => Promise<string>;

// Uploads and creation can have side effects. Submit explicitly and never retry
// the whole operation automatically after an uncertain network response.
export function useCommitLessonForm(target: LessonAuthoringTarget, slug: string) {
  return useMutation({
    mutationFn: async (commit: LessonCommit) => {
      const prepared = await prepareLessonWrite(target);
      const lessonId = await commit(prepared);
      invalidateLessonViews(target.courseId, slug, target.lessonId, lessonId);
      return lessonId;
    },
    retry: false,
    networkMode: "always",
  });
}
