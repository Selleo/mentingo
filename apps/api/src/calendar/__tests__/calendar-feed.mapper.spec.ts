import { mapCalendarFeedToEvents } from "../mappers/calendar-feed.mapper";

import {
  BERLIN_MEETING_START,
  BERLIN_WITHOUT_DEFINITION_FEED_BODY,
  BOGUS_BERLIN_FEED_BODY,
  INVALID_FEED_CASES,
  INVALID_FEED_ERROR_CODE,
  LONG_RUNNING_SERIES_CASES,
  MAPPED_EVENT_CASES,
  SYNC_WINDOW,
  TOO_LARGE_FEED_CASES,
  TOO_LARGE_FEED_ERROR_CODE,
} from "./calendar-feed.mapper.scenarios";

const wrapInCalendar = (calendarBody: string) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:test", calendarBody, "END:VCALENDAR"].join("\n");

const mapCalendarBody = (calendarBody: string) =>
  mapCalendarFeedToEvents(wrapInCalendar(calendarBody), SYNC_WINDOW);

describe("mapCalendarFeedToEvents", () => {
  it.each(MAPPED_EVENT_CASES)("$behavior", ({ calendarBody, expectedEvents }) => {
    expect(mapCalendarBody(calendarBody)).toMatchObject(expectedEvents);
  });

  it.each(LONG_RUNNING_SERIES_CASES)(
    "reaches the sync window for $behavior",
    ({ calendarBody, expectedCount, expectedFirstStart }) => {
      const events = mapCalendarBody(calendarBody);

      expect(events).toHaveLength(expectedCount);
      expect(events[0]).toMatchObject({ startsAt: expectedFirstStart });
    },
  );

  it.each(INVALID_FEED_CASES)("rejects a feed that $problem", ({ feedContent }) => {
    expect(() => mapCalendarFeedToEvents(feedContent, SYNC_WINDOW)).toThrow(
      expect.objectContaining({ errorCode: INVALID_FEED_ERROR_CODE }),
    );
  });

  it.each(TOO_LARGE_FEED_CASES)("refuses to cut down a feed that $problem", ({ calendarBody }) => {
    expect(() => mapCalendarBody(calendarBody)).toThrow(
      expect.objectContaining({ errorCode: TOO_LARGE_FEED_ERROR_CODE }),
    );
  });

  it("does not let one feed's time zone definitions change another feed's times", () => {
    mapCalendarBody(BOGUS_BERLIN_FEED_BODY);

    expect(mapCalendarBody(BERLIN_WITHOUT_DEFINITION_FEED_BODY)).toMatchObject([
      { startsAt: BERLIN_MEETING_START },
    ]);
  });
});
