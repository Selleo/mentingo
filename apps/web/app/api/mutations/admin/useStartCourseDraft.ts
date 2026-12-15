import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { COURSE_VERSIONS_QUERY_KEY } from "~/api/queries/admin/useCourseVersionOverview";
import { COURSE_VIEW_QUERY_KEY } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import { rememberDraftIds, waitForDraftWrites } from "~/api/utils/courseDraftHandoff";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

export function useStartCourseDraft() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (courseId: string) => {
      const response = await ApiClient.api.courseVersionControllerStartCourseDraft(courseId);
      return response.data;
    },
    onMutate: () => ({
      preparingToast: toast({
        variant: "loading",
        description: t("courseVersion.bar.preparingDraft"),
        duration: Number.POSITIVE_INFINITY,
      }),
    }),
    onSuccess: async ({ data }, courseId, context) => {
      rememberDraftIds(courseId, data.copiedIds);
      // Edits held for the draft land first, so the editor reloads on a draft that has them.
      await waitForDraftWrites();
      // The editor has to know about the draft before its content arrives to keep its place.
      await queryClient.invalidateQueries({ queryKey: COURSE_VERSIONS_QUERY_KEY });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: COURSE_VIEW_QUERY_KEY }),
      ]);
      context?.preparingToast.dismiss();
      toast({ variant: "default", description: t("courseVersion.toast.draftStarted") });
    },
    onError: (error, _courseId, context) => {
      context?.preparingToast.dismiss();
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
      });
    },
  });
}
