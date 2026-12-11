import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { invalidateCalendarSubscriptionData } from "~/api/utils/invalidateCalendarSubscriptionData";
import { useToast } from "~/components/ui/use-toast";

import type { UpdateCalendarSubscriptionBody } from "~/api/generated-api";

type UpdateCalendarSubscriptionVariables = {
  subscriptionId: string;
  body: UpdateCalendarSubscriptionBody;
};

export function useUpdateCalendarSubscription() {
  const { t } = useTranslation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ subscriptionId, body }: UpdateCalendarSubscriptionVariables) => {
      await ApiClient.api.calendarSubscriptionControllerUpdateCalendarSubscription(
        subscriptionId,
        body,
      );
    },
    onSuccess: async () => {
      await invalidateCalendarSubscriptionData();
      toast({ description: t("calendarSubscription.toast.updated") });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("calendarSubscription.toast.saveFailed"),
        ),
      });
    },
  });
}
