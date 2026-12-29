import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { COURSE_VERSIONS_QUERY_KEY } from "~/api/queries/admin/useCourseVersionOverview";
import { COURSE_VIEW_QUERY_KEY } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import { forgetDraftIds } from "~/api/utils/courseDraftHandoff";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

/** `onDraftClosed` runs before the queries refresh, while the draft's rows are still on screen. */
export function usePublishCourseDraftWording(onDraftClosed?: () => void) {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (courseId: string) => {
      const response =
        await ApiClient.api.courseVersionControllerPublishCourseDraftWording(courseId);
      return response.data;
    },
    onSuccess: async (_data, courseId) => {
      forgetDraftIds(courseId);
      onDraftClosed?.();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: COURSE_VERSIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: COURSE_VIEW_QUERY_KEY }),
      ]);
      toast({ variant: "default", description: t("courseVersion.toast.wordingPublished") });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
      });
    },
  });
}
