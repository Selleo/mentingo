import { isEqual } from "lodash-es";
import { useCallback, useRef } from "react";

import { draftIdOf } from "~/api/utils/courseDraftHandoff";

import type { SupportedLanguages } from "@repo/shared";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import type { Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

/**
 * Remembers which saved revision the form's values started from. The API refuses a save based on
 * an older revision instead of overwriting what someone else saved in the meantime.
 */
export const useLessonRevision = <TValues extends FieldValues>(
  form: UseFormReturn<TValues>,
  lesson: Lesson | null | undefined,
  language: SupportedLanguages,
) => {
  const baseline = useRef({ id: lesson?.id, language, revision: lesson?.contentRevision });

  /**
   * Call before the form takes a loaded lesson's values. Returns true when the form still has
   * unsaved edits to that same lesson, whose revision is then kept if the edits are kept.
   */
  const follow = useCallback(
    ({ keepsEdits }: { keepsEdits: boolean }) => {
      const previous = baseline.current;
      const isEditing =
        previous.id !== undefined &&
        previous.language === language &&
        !isEqual(form.getValues(), form.formState.defaultValues);
      const isSameLesson = previous.id === lesson?.id;
      const isMovingToDraft =
        previous.id !== undefined &&
        lesson?.id !== undefined &&
        draftIdOf(previous.id) === lesson.id;
      const keepsRevision = isEditing && ((isSameLesson && keepsEdits) || isMovingToDraft);

      baseline.current = {
        id: lesson?.id,
        language,
        revision: keepsRevision ? previous.revision : lesson?.contentRevision,
      };

      return isEditing && isSameLesson;
    },
    [form, language, lesson],
  );

  /** Follows this form's own save. A larger step means someone else saved in between. */
  const advance = useCallback((revision: number | undefined) => {
    const { current } = baseline;
    if (current.revision !== undefined && revision === current.revision + 1)
      baseline.current = { ...current, revision };
  }, []);

  const getRevision = useCallback(() => baseline.current.revision, []);

  return { follow, advance, getRevision };
};
