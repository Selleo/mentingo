import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { invalidateCalendarSubscriptionData } from "~/api/utils/invalidateCalendarSubscriptionData";
import { useToast } from "~/components/ui/use-toast";

export function useSyncCalendarSubscription() {
  const { t } = useTranslation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (subscriptionId: string) => {
      await ApiClient.api.calendarSubscriptionControllerSyncCalendarSubscription(subscriptionId);
    },
    onSuccess: async () => {
      await invalidateCalendarSubscriptionData();
      toast({ description: t("calendarSubscription.toast.syncQueued") });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("calendarSubscription.toast.syncFailed"),
        ),
      });
    },
  });
}
