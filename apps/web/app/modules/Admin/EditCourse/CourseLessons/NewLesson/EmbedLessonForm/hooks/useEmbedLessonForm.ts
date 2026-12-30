import { zodResolver } from "@hookform/resolvers/zod";
import { useParams } from "@remix-run/react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCreateEmbedLesson } from "~/api/mutations/admin/useCreateEmbedLesson";
import { useDeleteLesson } from "~/api/mutations/admin/useDeleteLesson";
import { useUpdateEmbedLesson } from "~/api/mutations/admin/useUpdateEmbedLesson";
import { courseQueryOptions } from "~/api/queries/admin/useBetaCourse";
import { queryClient } from "~/api/queryClient";
import { useLeaveModal } from "~/context/LeaveModalContext";
import { ContentTypes } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useDraftHandoffReset } from "~/modules/Admin/EditCourse/hooks/useDraftHandoffReset";
import { useLessonRevision } from "~/modules/Admin/EditCourse/hooks/useLessonRevision";

import { embedLessonFormSchema } from "../schemas/embedLessonForm.schema";

import type { EmbedLessonFormValues } from "../schemas/embedLessonForm.schema";
import type { SupportedLanguages } from "@repo/shared";
import type { Chapter, Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

type EmbedLessonFormProps = {
  chapterToEdit: Chapter | null;
  lessonToEdit?: Lesson | null;
  setContentTypeToDisplay: (contentTypeToDisplay: string) => void;
  language: SupportedLanguages;
};

export const useEmbedLessonForm = ({
  chapterToEdit,
  lessonToEdit,
  setContentTypeToDisplay,
  language,
}: EmbedLessonFormProps) => {
  const { t } = useTranslation();

  const { id: courseId } = useParams();

  const { mutateAsync: createLesson } = useCreateEmbedLesson();
  const { mutateAsync: updateLesson } = useUpdateEmbedLesson();
  const { mutateAsync: deleteLesson } = useDeleteLesson();
  const { setIsCurrectFormDirty } = useLeaveModal();

  const form = useForm<EmbedLessonFormValues>({
    resolver: zodResolver(embedLessonFormSchema(t)),
    defaultValues: {
      title: lessonToEdit?.title ?? "",
      type: "embed",
      resources: lessonToEdit?.lessonResources ?? [],
    },
    mode: "onChange",
  });

  const reset = useDraftHandoffReset(form, lessonToEdit?.id);
  const { follow, getRevision } = useLessonRevision(form, lessonToEdit, language);

  useEffect(() => {
    follow({ keepsEdits: false });
    reset({
      title: lessonToEdit?.title ?? "",
      type: "embed",
      resources: lessonToEdit?.lessonResources ?? [],
    });
  }, [follow, lessonToEdit, reset]);

  const onSubmit = async (values: EmbedLessonFormValues) => {
    if (!chapterToEdit || !courseId) return;

    if (lessonToEdit) {
      await updateLesson({
        data: {
          ...values,
          expectedRevision: getRevision(),
          lessonId: lessonToEdit.id,
          resources: values.resources || [],
          language,
        },
        lessonId: lessonToEdit.id,
        courseId,
      });
    } else {
      await createLesson({
        data: {
          ...values,
          chapterId: chapterToEdit.id,
          resources: values.resources || [],
        },
        courseId,
      });
    }

    setContentTypeToDisplay(ContentTypes.EMPTY);
    setIsCurrectFormDirty(false);
    await queryClient.invalidateQueries(courseQueryOptions(courseId, language));
  };

  const onDelete = async () => {
    if (!chapterToEdit?.id || !lessonToEdit?.id || !courseId) return;

    await deleteLesson({ chapterId: chapterToEdit?.id, lessonId: lessonToEdit.id });
    await queryClient.invalidateQueries(courseQueryOptions(courseId, language));
    setIsCurrectFormDirty(false);
    setContentTypeToDisplay(ContentTypes.EMPTY);
  };

  return { form, onSubmit, onDelete };
};
