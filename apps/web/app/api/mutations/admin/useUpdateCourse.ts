import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { COURSE_VIEW_QUERY_KEY, getCourseQueryKey } from "~/api/queries/useCourse";
import { globalSettingsQueryOptions } from "~/api/queries/useGlobalSettings";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { invalidateCourseListData } from "~/api/utils/invalidateCourseListData";
import {
  restoreCourseOverviewCache,
  updateCourseOverviewCache,
} from "~/api/utils/updateCourseOverviewCache";
import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../../api-client";

import type { UpdateCourseBody } from "../../generated-api";
import type { SupportedLanguages } from "@repo/shared";
import type { CourseOverviewCacheSnapshot } from "~/api/utils/updateCourseOverviewCache";

type UpdateCourseOptions = {
  data: UpdateCourseBody;
  courseId: string;
  /**
   * Inline edits on the course page: the new values are shown at once (optimistic update) and
   * put back if the save fails, instead of waiting for the save and refetching the course.
   */
  courseOverviewCache?: {
    categoryTitle?: string;
    idOrSlug: string;
    language: SupportedLanguages;
  };
};

type UpdateCourseContext = {
  courseOverviewSnapshot?: CourseOverviewCacheSnapshot;
};

export function useUpdateCourse() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (options: UpdateCourseOptions) => {
      const response = await ApiClient.api.courseControllerUpdateCourse(
        options.courseId,
        options.data,
      );

      return response.data;
    },
    onMutate: async ({ courseOverviewCache, data }): Promise<UpdateCourseContext> => {
      if (!courseOverviewCache) return {};

      const { categoryTitle, idOrSlug, language } = courseOverviewCache;

      // A course fetch still on its way back would overwrite the new values with the old ones.
      await queryClient.cancelQueries({ queryKey: getCourseQueryKey(idOrSlug, language) });

      return {
        courseOverviewSnapshot: updateCourseOverviewCache({
          categoryTitle,
          data,
          idOrSlug,
          language,
        }),
      };
    },
    onSuccess: async (_data, options) => {
      // Inline edits already show the saved values, so the course is not fetched again.
      if (!options.courseOverviewCache) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: [COURSE_QUERY_KEY, { id: options.courseId }],
          }),
          queryClient.invalidateQueries({
            queryKey: COURSE_VIEW_QUERY_KEY,
          }),
        ]);
      }

      if (options.data.status) {
        await queryClient.invalidateQueries(globalSettingsQueryOptions);
      }

      await invalidateCourseListData();

      toast({ description: t("adminCourseView.toast.courseUpdatedSuccessfully") });
    },
    onError: (error, options, context) => {
      if (options.courseOverviewCache && context?.courseOverviewSnapshot) {
        restoreCourseOverviewCache({
          idOrSlug: options.courseOverviewCache.idOrSlug,
          language: options.courseOverviewCache.language,
          snapshot: context.courseOverviewSnapshot,
        });
      }

      toast({
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
        variant: "destructive",
      });
    },
  });
}
