import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../api-client";
import { currentUserQueryOptions } from "../queries/useCurrentUser";
import { queryClient } from "../queryClient";

import type { UpdateUserProfileBody } from "~/modules/Profile/types";

type UpdateUserProfileOptions = {
  data: UpdateUserProfileBody;
  id: string;
  userAvatar?: File;
};

type UpdateUserProfileProps = {
  handleOnSuccess: () => void;
};

export function useUpdateUserProfile({ handleOnSuccess }: UpdateUserProfileProps) {
  const { toast } = useToast();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (options: UpdateUserProfileOptions) => {
      const formData: {
        userAvatar?: File;
        data?: string;
      } = {};

      if (options.userAvatar) {
        formData.userAvatar = options.userAvatar;
      }

      if (options.data && Object.keys(options.data).length) {
        const { userAvatar, ...updateData } = options.data;
        formData.data = JSON.stringify({
          ...updateData,
          ...(!options.userAvatar && userAvatar === null && { userAvatar: null }),
        });
      }

      const response = await ApiClient.api.userControllerUpdateUserProfile(formData);

      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries(currentUserQueryOptions);
      queryClient.invalidateQueries({ queryKey: ["user-details", variables.id] });

      toast({ description: t("changeUserInformationView.toast.userDetailsUpdatedSuccessfully") });

      handleOnSuccess();
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong")),
      });
    },
  });
}
