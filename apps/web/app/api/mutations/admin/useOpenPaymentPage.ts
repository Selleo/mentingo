import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { TENANT_SUBSCRIPTION_QUERY_KEY } from "~/api/queries/admin/useTenantSubscription";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { OpenSubscriptionPaymentPageBody } from "~/api/generated-api";

/** Leads to the payment provider to pay an overdue amount or change the card. */
export function useOpenPaymentPage() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (purpose: OpenSubscriptionPaymentPageBody["purpose"]) => {
      const response = await ApiClient.api.tenantSubscriptionControllerOpenSubscriptionPaymentPage({
        purpose,
      });

      return response.data.data;
    },
    retry: false,
    onSuccess: ({ url }) => window.location.assign(url),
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
