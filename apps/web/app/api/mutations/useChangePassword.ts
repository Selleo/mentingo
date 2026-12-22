import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../api-client";
import { currentUserQueryOptions, passwordStatusQueryOptions } from "../queries";
import { useCurrentUserSuspense } from "../queries/useCurrentUser";
import { queryClient } from "../queryClient";

import type { ChangePasswordBody } from "../generated-api";

type ChangePasswordOptions = {
  data: ChangePasswordBody;
  hasPassword: boolean;
};

export function useChangePassword() {
  const { data: currentUser } = useCurrentUserSuspense();
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (options: ChangePasswordOptions) => {
      const response = await ApiClient.api.userControllerChangePassword(
        { id: currentUser.id },
        options.data,
      );

      return response.data;
    },
    onSuccess: async (_data, options) => {
      await queryClient.invalidateQueries(passwordStatusQueryOptions);
      await queryClient.invalidateQueries(currentUserQueryOptions);

      toast({
        variant: "default",
        description: t(
          options.hasPassword
            ? "changePasswordView.toast.passwordChangedSuccessfully"
            : "changePasswordView.toast.passwordCreatedSuccessfully",
        ),
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
      });
    },
  });
}
