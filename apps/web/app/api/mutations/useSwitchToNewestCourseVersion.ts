import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { COURSE_VERSIONS_QUERY_KEY } from "~/api/queries/admin/useCourseVersionOverview";
import { COURSE_VIEW_QUERY_KEY } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

export function useSwitchToNewestCourseVersion() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (courseId: string) => {
      const response =
        await ApiClient.api.courseVersionControllerSwitchToNewestCourseVersion(courseId);
      return response.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: COURSE_VERSIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: COURSE_VIEW_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["lesson"] }),
      ]);
      toast({ variant: "default", description: t("courseVersion.toast.switchedToNewest") });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
      });
    },
  });
}
