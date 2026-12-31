import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { TENANT_SUBSCRIPTION_QUERY_KEY } from "~/api/queries/admin/useTenantSubscription";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";

import type { SaveCompanyDetailsBody } from "~/api/generated-api";

export function useSaveCompanyDetails() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (companyDetails: SaveCompanyDetailsBody) => {
      const response =
        await ApiClient.api.tenantSubscriptionControllerSaveCompanyDetails(companyDetails);

      return response.data.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY] });
      toast({ description: t("tenantSubscription.company.saved") });
    },
    onError: (error) => {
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
