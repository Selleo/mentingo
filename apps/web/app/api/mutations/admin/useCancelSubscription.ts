import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { TENANT_SUBSCRIPTION_QUERY_KEY } from "~/api/queries/admin/useTenantSubscription";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { CancelSubscriptionBody } from "~/api/generated-api";

/** Cancels on the terms that were shown. When they no longer hold, it is refused and the new ones are loaded. */
export function useCancelSubscription() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (confirmed: CancelSubscriptionBody) => {
      const response =
        await ApiClient.api.tenantSubscriptionControllerCancelSubscription(confirmed);

      return response.data.data;
    },
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY] });
      toast({ description: t("tenantSubscription.cancellation.saved") });
    },
    onError: async (error) => {
      await queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY] });
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("tenantSubscription.errors.unavailable"),
        ),
      });
    },
  });
}
