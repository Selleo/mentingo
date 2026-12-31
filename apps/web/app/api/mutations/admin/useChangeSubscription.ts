import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import {
  TENANT_SUBSCRIPTION_OVERVIEW_QUERY_KEY,
  TENANT_SUBSCRIPTION_QUERY_KEY,
} from "~/api/queries/admin/useTenantSubscription";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { ChangeSubscriptionBody } from "~/api/generated-api";

/** Opens the payment page when the change has to be paid now; otherwise it is already recorded. */
export function useChangeSubscription() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (change: ChangeSubscriptionBody) => {
      const response = await ApiClient.api.tenantSubscriptionControllerChangeSubscription(change);

      return response.data.data;
    },
    retry: false,
    onSuccess: async ({ checkoutUrl }) => {
      if (checkoutUrl) {
        window.location.assign(checkoutUrl);
        return;
      }

      // Not the quote as well: it would be refused now, because the change is already recorded.
      await queryClient.invalidateQueries({ queryKey: TENANT_SUBSCRIPTION_OVERVIEW_QUERY_KEY });
      toast({ description: t("tenantSubscription.change.saved") });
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
