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
  withLessonMoved,
} from "~/api/utils/courseCurriculumOrder";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../../api-client";

type ChangeLessonDisplayOrderOptions = {
  courseId: string;
  lesson: { lessonId: string; displayOrder: number };
};

type SaveLessonDisplayOrderOptions = ChangeLessonDisplayOrderOptions & {
  cachedCourses: CachedCourses;
};

/** Shows the new lesson order at once and puts the previous one back if the save fails. */
export function useChangeLessonDisplayOrder() {
  const { toast } = useToast();
  const { t } = useTranslation();

  const mutation = useMutation({
    mutationFn: async ({ lesson }: SaveLessonDisplayOrderOptions) => {
      const response = await ApiClient.api.lessonControllerUpdateLessonDisplayOrder(lesson);

      return response.data;
    },
    onSuccess: () => {
      toast({
        description: t(
          "adminCourseView.curriculum.lesson.toast.lessonDisplayOrderUpdatedSuccessfully",
        ),
      });
    },
    onError: (error, { cachedCourses }) => {
      restoreCachedCourses(cachedCourses);
      toast({
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("adminCourseView.curriculum.lesson.toast.errorWhileUpdating"),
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
    (options: ChangeLessonDisplayOrderOptions) => {
      const cachedCourses = reorderCachedCourse(options.courseId, (course) =>
        withLessonMoved(course, options.lesson.lessonId, options.lesson.displayOrder),
      );
      mutate({ ...options, cachedCourses });
    },
    [mutate],
  );

  return { ...mutation, mutate: reorderAndSave };
}
