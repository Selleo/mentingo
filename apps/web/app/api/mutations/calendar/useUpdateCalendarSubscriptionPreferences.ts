import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { invalidateCalendarSubscriptionData } from "~/api/utils/invalidateCalendarSubscriptionData";
import { useToast } from "~/components/ui/use-toast";

import type { UpdateCalendarSubscriptionPreferencesBody } from "~/api/generated-api";

type UpdateCalendarSubscriptionPreferencesVariables = {
  subscriptionId: string;
  preferences: UpdateCalendarSubscriptionPreferencesBody;
};

export function useUpdateCalendarSubscriptionPreferences() {
  const { t } = useTranslation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      subscriptionId,
      preferences,
    }: UpdateCalendarSubscriptionPreferencesVariables) => {
      await ApiClient.api.calendarSubscriptionControllerUpdateCalendarSubscriptionPreferences(
        subscriptionId,
        preferences,
      );
    },
    onSuccess: invalidateCalendarSubscriptionData,
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("calendarSubscription.toast.preferencesFailed"),
        ),
      });
    },
  });
}
