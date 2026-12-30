import { useMutation } from "@tanstack/react-query";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { getCourseQueryKey } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import {
  type CachedCourses,
  reorderCachedCourse,
  restoreCachedCourses,
  withChapterMoved,
} from "~/api/utils/courseCurriculumOrder";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../../api-client";

type ChangeChapterDisplayOrderOptions = {
  courseId: string;
  chapter: { chapterId: string; displayOrder: number };
};

type SaveChapterDisplayOrderOptions = ChangeChapterDisplayOrderOptions & {
  cachedCourses: CachedCourses;
};

/** Shows the new chapter order at once and puts the previous one back if the save fails. */
export function useChangeChapterDisplayOrder() {
  const { toast } = useToast();
  const { t } = useTranslation();

  const mutation = useMutation({
    mutationFn: async ({ chapter }: SaveChapterDisplayOrderOptions) => {
      const response = await ApiClient.api.chapterControllerUpdateChapterDisplayOrder(chapter);

      return response.data;
    },
    onSuccess: () => {
      toast({
        description: t(
          "adminCourseView.curriculum.chapter.toast.chapterDisplayOrderUpdatedSuccessfully",
        ),
      });
    },
    onError: (error, { cachedCourses }) => {
      restoreCachedCourses(cachedCourses);
      toast({
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("adminCourseView.curriculum.chapter.toast.errorWhileUpdating"),
        ),
        variant: "destructive",
      });
    },
    onSettled: async (_data, _error, { courseId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY, { id: courseId }] }),
        queryClient.invalidateQueries({ queryKey: getCourseQueryKey(courseId) }),
      ]);
    },
  });
  const { mutate } = mutation;

  const reorderAndSave = useCallback(
    (options: ChangeChapterDisplayOrderOptions) => {
      const cachedCourses = reorderCachedCourse(options.courseId, (course) =>
        withChapterMoved(course, options.chapter.chapterId, options.chapter.displayOrder),
      );
      mutate({ ...options, cachedCourses });
    },
    [mutate],
  );

  return { ...mutation, mutate: reorderAndSave };
}
