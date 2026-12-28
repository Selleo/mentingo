import { zodResolver } from "@hookform/resolvers/zod";
import { isEqual } from "lodash-es";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCreateBetaContentLesson } from "~/api/mutations/admin/useBetaCreateContentLesson";
import { useDeleteLesson } from "~/api/mutations/admin/useDeleteLesson";
import { useUpdateContentLesson } from "~/api/mutations/admin/useUpdateContentLesson";
import { draftIdOf } from "~/api/utils/courseDraftHandoff";
import { useLeaveModal } from "~/context/LeaveModalContext";
import {
  type Chapter,
  ContentTypes,
  type Lesson,
  LessonType,
} from "~/modules/Admin/EditCourse/EditCourse.types";
import { useDraftHandoffReset } from "~/modules/Admin/EditCourse/hooks/useDraftHandoffReset";

import { contentLessonFormSchema } from "../validators/useContentLessonFormSchema";

import type { ContentLessonFormValues } from "../validators/useContentLessonFormSchema";
import type { SupportedLanguages } from "@repo/shared";

type ContentLessonFormProps = {
  chapterToEdit: Chapter | null;
  lessonToEdit: Lesson | null;
  setContentTypeToDisplay: (contentTypeToDisplay: string) => void;
  setOpenChapter?: (chapterId: string) => void;
  language: SupportedLanguages;
  contextId?: string;
};

export const useContentLessonForm = ({
  chapterToEdit,
  lessonToEdit,
  setContentTypeToDisplay,
  setOpenChapter,
  language,
  contextId,
}: ContentLessonFormProps) => {
  const { mutateAsync: createContentLesson } = useCreateBetaContentLesson();
  const { mutateAsync: updateTextBlockItem } = useUpdateContentLesson();
  const { mutateAsync: deleteLesson } = useDeleteLesson();
  const { isLeavingContent, setIsCurrectFormDirty } = useLeaveModal();
  const { t } = useTranslation();

  const form = useForm<ContentLessonFormValues>({
    resolver: zodResolver(contentLessonFormSchema(t)),
    defaultValues: {
      title: lessonToEdit?.title || "",
      description: lessonToEdit?.description || "",
      type: LessonType.CONTENT,
    },
  });

  const reset = useDraftHandoffReset(form, lessonToEdit?.id);

  // A background refetch can return a newer inline edit while this form still
  // has unsaved values. Keep both those values and the revision they started from.
  const baseline = useRef({
    id: lessonToEdit?.id,
    language,
    revision: lessonToEdit?.contentRevision,
  });
  useEffect(() => {
    if (!lessonToEdit) {
      baseline.current = { id: undefined, language, revision: undefined };
      return;
    }
    const previous = baseline.current;
    const editing =
      previous.language === language &&
      previous.id !== undefined &&
      !isEqual(form.getValues(), form.formState.defaultValues);
    if (editing && previous.id === lessonToEdit.id) return;
    const movingToDraft = editing && previous.id && draftIdOf(previous.id) === lessonToEdit.id;
    baseline.current = {
      id: lessonToEdit.id,
      language,
      revision: movingToDraft ? previous.revision : lessonToEdit.contentRevision,
    };
    reset({
      title: lessonToEdit.title,
      description: lessonToEdit.description,
      type: LessonType.CONTENT,
    });
  }, [form, language, lessonToEdit, reset]);

  const onSubmit = async (values: ContentLessonFormValues) => {
    if (!chapterToEdit) return;

    try {
      if (lessonToEdit) {
        await updateTextBlockItem({
          data: {
            ...values,
            expectedRevision: baseline.current.revision,
            language,
          },
          lessonId: lessonToEdit.id,
        });
      } else {
        await createContentLesson({
          data: {
            ...values,
            chapterId: chapterToEdit.id,
            contextId,
          },
        });
        setOpenChapter && setOpenChapter(chapterToEdit.id);
      }

      if (!isLeavingContent) setContentTypeToDisplay(ContentTypes.EMPTY);

      setIsCurrectFormDirty(false);
    } catch (error) {
      console.error("Error creating text block:", error);
    }
  };

  const onDelete = async () => {
    if (!chapterToEdit?.id || !lessonToEdit?.id) {
      console.error("Course ID or Chapter ID is missing.");
      return;
    }

    try {
      await deleteLesson({ chapterId: chapterToEdit?.id, lessonId: lessonToEdit.id });
      setContentTypeToDisplay(ContentTypes.EMPTY);
    } catch (error) {
      console.error("Failed to delete chapter:", error);
    }
  };

  return { form, onSubmit, onDelete };
};
