import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { courseTranslationJobKey } from "~/api/queries/admin/useCourseTranslationJob";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { SupportedLanguages } from "@repo/shared";

type GenerateTranslationsOptions = {
  courseId: string;
  language: SupportedLanguages;
};

export default function useGenerateMissingTranslations() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (options: GenerateTranslationsOptions) => {
      const { courseId, language } = options;

      const response = await ApiClient.api.courseControllerStartTranslationJob(courseId, {
        language,
      });

      return response.data;
    },
    onSuccess: (response, { courseId, language }) => {
      queryClient.setQueryData(courseTranslationJobKey(courseId, language), response.data);
    },
    onError: (error) => {
      toast({
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
        variant: "destructive",
      });
    },
  });
}
