import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { getAdminRegistrationFormQueryKey } from "~/api/queries/admin/useAdminRegistrationForm";
import { REGISTRATION_FORM_QUERY_KEY } from "~/api/queries/useRegistrationForm";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { UpdateRegistrationFormBody } from "~/api/generated-api";

export function useUpdateRegistrationForm() {
  const { t } = useTranslation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: UpdateRegistrationFormBody) => {
      const response = await ApiClient.api.settingsControllerUpdateRegistrationForm(data);

      return response.data;
    },
    onSuccess: async () => {
      toast({ description: t("registrationFormBuilder.toast.saved") });
      queryClient.invalidateQueries({ queryKey: [REGISTRATION_FORM_QUERY_KEY] });
      // Stays pending until the saved form is reloaded, because the next save is built from it.
      await queryClient.invalidateQueries({ queryKey: getAdminRegistrationFormQueryKey() });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
      });
    },
  });
}
