import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { useStartCourseDraft } from "~/api/mutations/admin/useStartCourseDraft";
import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { COURSE_VIEW_QUERY_KEY } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import { isDraftRequiredError } from "~/api/utils/courseDraftRequests";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { SupportedLanguages } from "@repo/shared";

type CreateLanguageOptions = {
  language: SupportedLanguages;
  courseId: string;
};

/**
 * Adds a language to the course. Once learners have started the course, the language goes into a
 * draft of the next version, which is started first when there is none yet.
 */
export function useCreateLanguage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { mutateAsync: startDraft } = useStartCourseDraft();

  return useMutation({
    mutationFn: async ({ courseId, language }: CreateLanguageOptions) => {
      const createLanguage = () =>
        ApiClient.api.courseControllerCreateLanguage(courseId, { language });

      try {
        await createLanguage();
        return { addedToNewDraft: false };
      } catch (error) {
        if (!isDraftRequiredError(error)) throw error;

        await startDraft(courseId);
        await createLanguage();
        return { addedToNewDraft: true };
      }
    },
    onSuccess: async ({ addedToNewDraft }) => {
      toast({
        description: addedToNewDraft
          ? t("adminCourseView.createLanguage.addedToDraft")
          : t("adminCourseView.createLanguage.success"),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: COURSE_VIEW_QUERY_KEY }),
      ]);
    },
    onError: (error) => {
      toast({
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
        variant: "destructive",
      });
    },
  });
}
