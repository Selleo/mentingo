import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import { CALENDAR_SUBSCRIPTIONS_QUERY_KEY } from "./useCalendarSubscriptions";

export const visibleCalendarSubscriptionsQueryOptions = queryOptions({
  queryKey: [...CALENDAR_SUBSCRIPTIONS_QUERY_KEY, "visible"],
  queryFn: async () => {
    const response =
      await ApiClient.api.calendarSubscriptionControllerGetVisibleCalendarSubscriptions();
    return response.data.data;
  },
});

export function useVisibleCalendarSubscriptions() {
  return useQuery(visibleCalendarSubscriptionsQueryOptions);
}
