import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { invalidateCalendarSubscriptionData } from "~/api/utils/invalidateCalendarSubscriptionData";
import { useToast } from "~/components/ui/use-toast";

import type { CreateCalendarSubscriptionBody } from "~/api/generated-api";

export function useCreateCalendarSubscription() {
  const { t } = useTranslation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (body: CreateCalendarSubscriptionBody) => {
      const response =
        await ApiClient.api.calendarSubscriptionControllerCreateCalendarSubscription(body);
      return response.data.data;
    },
    onSuccess: async () => {
      await invalidateCalendarSubscriptionData();
      toast({ description: t("calendarSubscription.toast.created") });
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
