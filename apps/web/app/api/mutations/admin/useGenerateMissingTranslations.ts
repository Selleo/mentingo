import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { courseTranslationJobKey } from "~/api/queries/admin/useCourseTranslationJob";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { SupportedLanguages } from "@repo/shared";

export const GENERATE_MISSING_TRANSLATIONS_MUTATION_KEY = [
  "generate-missing-translations",
] as const;

export type GenerateTranslationsOptions = {
  courseId: string;
  language: SupportedLanguages;
};

export default function useGenerateMissingTranslations() {
  const { t } = useTranslation();
  const { toast } = useToast();

  return useMutation({
    mutationKey: GENERATE_MISSING_TRANSLATIONS_MUTATION_KEY,
    mutationFn: async (options: GenerateTranslationsOptions) => {
      const { courseId, language } = options;

      const response = await ApiClient.api.courseControllerStartTranslationJob(courseId, {
        language,
      });

      return response.data;
    },
    onSuccess: async (response, { courseId, language }) => {
      const queryKey = courseTranslationJobKey(courseId, language);
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, response.data);
    },
    onError: (error) => {
      toast({
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
        variant: "destructive",
      });
    },
  });
}
