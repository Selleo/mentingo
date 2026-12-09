import { CALENDAR_SUBSCRIPTION_ERROR_CODES } from "@repo/shared";

import { CalendarFeedClient, CalendarFeedError } from "src/calendar/clients/calendar-feed.client";

import type { Provider } from "@nestjs/common";

export type CalendarFeedClientDouble = {
  downloadFeed: jest.Mock<Promise<string>, [string]>;
  feedsByUrl: Map<string, string>;
};

export const createCalendarFeedClientDouble = (): CalendarFeedClientDouble => ({
  downloadFeed: jest.fn(),
  feedsByUrl: new Map(),
});

export const provideCalendarFeedClientDouble = (
  calendarFeedClientDouble: CalendarFeedClientDouble,
): Provider => ({
  provide: CalendarFeedClient,
  useValue: calendarFeedClientDouble,
});

/** Serves feeds registered in `feedsByUrl`; any other address behaves like a feed that cannot be reached. */
export const resetCalendarFeedClientDouble = (
  calendarFeedClientDouble: CalendarFeedClientDouble,
) => {
  calendarFeedClientDouble.feedsByUrl.clear();
  calendarFeedClientDouble.downloadFeed.mockReset();
  calendarFeedClientDouble.downloadFeed.mockImplementation(async (feedUrl) => {
    const feedContent = calendarFeedClientDouble.feedsByUrl.get(feedUrl);
    if (feedContent !== undefined) return feedContent;

    throw new CalendarFeedError(
      CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_UNREACHABLE,
      "Calendar feed is not served by the test double",
    );
  });
};
