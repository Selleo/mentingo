import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { TENANT_SUBSCRIPTION_QUERY_KEY } from "~/api/queries/admin/useTenantSubscription";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

/** Stops the renewal. Access lasts until the end of the paid period. */
export function useCancelSubscription() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async () => {
      const response = await ApiClient.api.tenantSubscriptionControllerCancelSubscription();

      return response.data.data;
    },
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY] });
      toast({ description: t("tenantSubscription.cancellation.saved") });
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY] });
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
