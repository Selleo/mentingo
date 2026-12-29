import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCreateBetaContentLesson } from "~/api/mutations/admin/useBetaCreateContentLesson";
import { useDeleteLesson } from "~/api/mutations/admin/useDeleteLesson";
import { useUpdateContentLesson } from "~/api/mutations/admin/useUpdateContentLesson";
import { useLeaveModal } from "~/context/LeaveModalContext";
import {
  type Chapter,
  ContentTypes,
  type Lesson,
  LessonType,
} from "~/modules/Admin/EditCourse/EditCourse.types";
import { useDraftHandoffReset } from "~/modules/Admin/EditCourse/hooks/useDraftHandoffReset";
import { useLessonRevision } from "~/modules/Admin/EditCourse/hooks/useLessonRevision";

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

  const { follow, getRevision } = useLessonRevision(form, lessonToEdit, language);

  useEffect(() => {
    // A background refetch can return a newer inline edit while this form still
    // has unsaved values. Keep both those values and the revision they started from.
    const hasUnsavedEdits = follow({ keepsEdits: true });
    if (!lessonToEdit || hasUnsavedEdits) return;
    reset({
      title: lessonToEdit.title,
      description: lessonToEdit.description,
      type: LessonType.CONTENT,
    });
  }, [follow, lessonToEdit, reset]);

  const onSubmit = async (values: ContentLessonFormValues) => {
    if (!chapterToEdit) return;

    try {
      if (lessonToEdit) {
        await updateTextBlockItem({
          data: {
            ...values,
            expectedRevision: getRevision(),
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
