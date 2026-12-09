import { CALENDAR_SUBSCRIPTION_STATUSES, type SupportedLanguages } from "@repo/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { ApiClient } from "~/api/api-client";
import { invalidateCalendarEventData } from "~/api/utils/invalidateCalendarEventData";

export const CALENDAR_SUBSCRIPTIONS_QUERY_KEY = ["calendar-subscriptions"];

export const calendarSubscriptionsQueryOptions = (language: SupportedLanguages) =>
  queryOptions({
    queryKey: [...CALENDAR_SUBSCRIPTIONS_QUERY_KEY, "managed", language],
    queryFn: async () => {
      const response = await ApiClient.api.calendarSubscriptionControllerGetCalendarSubscriptions({
        language,
      });
      return response.data.data;
    },
    refetchInterval: (query) =>
      query.state.data?.some(
        (subscription) => subscription.status === CALENDAR_SUBSCRIPTION_STATUSES.SYNCING,
      )
        ? 3_000
        : false,
  });

/** Refreshes calendar events once a background sync finishes, since the events only exist after it. */
export function useCalendarSubscriptions(language: SupportedLanguages) {
  const subscriptionsQuery = useQuery(calendarSubscriptionsQueryOptions(language));
  const syncingSubscriptionIds = useRef(new Set<string>());

  useEffect(() => {
    if (!subscriptionsQuery.data) return;

    const currentlySyncingIds = new Set(
      subscriptionsQuery.data
        .filter((subscription) => subscription.status === CALENDAR_SUBSCRIPTION_STATUSES.SYNCING)
        .map((subscription) => subscription.id),
    );
    const hasFinishedSync = [...syncingSubscriptionIds.current].some(
      (subscriptionId) => !currentlySyncingIds.has(subscriptionId),
    );

    syncingSubscriptionIds.current = currentlySyncingIds;
    if (hasFinishedSync) void invalidateCalendarEventData();
  }, [subscriptionsQuery.data]);

  return subscriptionsQuery;
}
