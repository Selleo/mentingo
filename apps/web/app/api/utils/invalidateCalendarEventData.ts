import { CALENDAR_EVENT_DETAILS_QUERY_KEY } from "~/api/queries/calendar/useCalendarEventDetails";
import { CALENDAR_EVENTS_QUERY_KEY } from "~/api/queries/calendar/useCalendarEvents";
import { queryClient } from "~/api/queryClient";

const DASHBOARD_CALENDAR_EVENTS_QUERY_KEY = ["calendar/dashboard/events"];

export const invalidateCalendarEventData = async () => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: CALENDAR_EVENTS_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: CALENDAR_EVENT_DETAILS_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: DASHBOARD_CALENDAR_EVENTS_QUERY_KEY }),
  ]);
};
