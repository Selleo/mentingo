import { CALENDAR_SUBSCRIPTIONS_QUERY_KEY } from "~/api/queries/calendar/useCalendarSubscriptions";
import { queryClient } from "~/api/queryClient";

import { invalidateCalendarEventData } from "./invalidateCalendarEventData";

export const invalidateCalendarSubscriptionData = async () => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: CALENDAR_SUBSCRIPTIONS_QUERY_KEY }),
    invalidateCalendarEventData(),
  ]);
};
