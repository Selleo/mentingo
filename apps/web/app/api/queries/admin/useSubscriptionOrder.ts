import { SUBSCRIPTION_ORDER_FULFILLMENTS, SUBSCRIPTION_ORDER_PAYMENTS } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { ApiClient } from "~/api/api-client";
import { queryClient } from "~/api/queryClient";

import {
  TENANT_SUBSCRIPTION_OVERVIEW_QUERY_KEY,
  TENANT_SUBSCRIPTION_QUERY_KEY,
} from "./useTenantSubscription";

const ORDER_POLL_INTERVAL_MILLISECONDS = 3000;
/** About five minutes. An order without an outcome by then needs a person, not more requests. */
const MAXIMUM_ORDER_REQUESTS = 100;

type UseSubscriptionOrderOptions = {
  orderId: string | null;
  /** Asks again until the order has an outcome. */
  isOutcomeExpected: boolean;
};

/** What became of the order whose payment page the administrator came back from. */
export function useSubscriptionOrder({ orderId, isOutcomeExpected }: UseSubscriptionOrderOptions) {
  const query = useQuery({
    queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY, "order", orderId],
    queryFn: async () => {
      const response = await ApiClient.api.tenantSubscriptionControllerGetSubscriptionOrder(
        orderId ?? "",
      );

      return response.data.data;
    },
    enabled: Boolean(orderId),
    staleTime: 0,
    refetchInterval: ({ state: { data, dataUpdateCount, errorUpdateCount } }) => {
      const isWaiting =
        !data ||
        data.payment === SUBSCRIPTION_ORDER_PAYMENTS.PENDING ||
        data.fulfillment === SUBSCRIPTION_ORDER_FULFILLMENTS.PENDING;
      const canAskAgain = dataUpdateCount + errorUpdateCount < MAXIMUM_ORDER_REQUESTS;

      return isOutcomeExpected && isWaiting && canAskAgain
        ? ORDER_POLL_INTERVAL_MILLISECONDS
        : false;
    },
  });

  const payment = query.data?.payment;
  const fulfillment = query.data?.fulfillment;

  // The subscription on the page was read before the order got this far.
  useEffect(() => {
    if (payment && payment !== SUBSCRIPTION_ORDER_PAYMENTS.PENDING)
      void queryClient.invalidateQueries({ queryKey: TENANT_SUBSCRIPTION_OVERVIEW_QUERY_KEY });
  }, [payment, fulfillment]);

  return query;
}
