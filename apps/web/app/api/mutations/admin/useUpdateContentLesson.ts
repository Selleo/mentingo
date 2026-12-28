import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { COURSE_STUDENTS_PROGRESS_QUERY_KEY } from "~/api/queries/admin/useCourseStudentsProgress";
import { RESOURCE_LIBRARY_ASSETS_QUERY_KEY } from "~/api/queries/useResourceLibraryAssets";
import { queryClient } from "~/api/queryClient";
import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../../api-client";

import type { BetaUpdateLessonBody } from "../../generated-api";
import type { AxiosError } from "axios";

type UpdateContentLessonOptions = {
  data: BetaUpdateLessonBody;
  lessonId: string;
};

export function useUpdateContentLesson() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (options: UpdateContentLessonOptions) => {
      const response = await ApiClient.api.lessonControllerBetaUpdateLesson(
        { ...options.data },
        {
          id: options.lessonId,
        },
      );

      return response.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY] });
      await queryClient.invalidateQueries({ queryKey: ["course"] });
      queryClient.invalidateQueries({ queryKey: COURSE_STUDENTS_PROGRESS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: RESOURCE_LIBRARY_ASSETS_QUERY_KEY });

      toast({
        description: t("adminCourseView.curriculum.lesson.toast.contentLessonUpdatedSuccessfully"),
      });
    },
    onError: (error: AxiosError) => {
      const data = error.response?.data as { message?: string; count?: number } | undefined;
      // The curriculum form has no side-by-side conflict review. A failed
      // save leaves it open so the author can copy the original edits.
      const message =
        data?.message === "studentLessonView.inline.conflict"
          ? "adminCourseView.curriculum.lesson.toast.contentLessonConflict"
          : (data?.message ?? "common.toast.somethingWentWrong");
      toast({
        description: t(message, { count: data?.count }),
        variant: "destructive",
      });
    },
  });
}
