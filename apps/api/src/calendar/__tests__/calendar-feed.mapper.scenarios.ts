import {
  CALENDAR_SUBSCRIPTION_ERROR_CODES,
  CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS,
} from "@repo/shared";

export const SYNC_WINDOW = {
  start: "2026-11-09T00:00:00.000Z",
  end: "2027-06-09T00:00:00.000Z",
} as const;

const WARSAW_TIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Warsaw",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
].join("\n");

export const MAPPED_EVENT_CASES = [
  {
    behavior: "converts zoned recurring events, skips excluded dates and applies moved occurrences",
    calendarBody: [
      WARSAW_TIMEZONE,
      "BEGIN:VEVENT",
      "UID:weekly",
      "DTSTART;TZID=Europe/Warsaw:20261207T100000",
      "DTEND;TZID=Europe/Warsaw:20261207T110000",
      "RRULE:FREQ=WEEKLY;COUNT=4",
      "EXDATE;TZID=Europe/Warsaw:20261221T100000",
      "SUMMARY:Weekly sync",
      "URL:https://example.com/meeting",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:weekly",
      "RECURRENCE-ID;TZID=Europe/Warsaw:20261214T100000",
      "DTSTART;TZID=Europe/Warsaw:20261214T150000",
      "DTEND;TZID=Europe/Warsaw:20261214T160000",
      "SUMMARY:Weekly sync (moved)",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      {
        externalEventId: "weekly::2026-12-07T10:00:00",
        title: "Weekly sync",
        startsAt: "2026-12-07T09:00:00.000Z",
        endsAt: "2026-12-07T10:00:00.000Z",
        timezone: "Europe/Warsaw",
        webLink: "https://example.com/meeting",
      },
      {
        externalEventId: "weekly::2026-12-28T10:00:00",
        title: "Weekly sync",
        startsAt: "2026-12-28T09:00:00.000Z",
      },
      {
        externalEventId: "weekly::2026-12-14T10:00:00",
        title: "Weekly sync (moved)",
        startsAt: "2026-12-14T14:00:00.000Z",
      },
    ],
  },
  {
    behavior: "keeps all-day events on their calendar dates",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:holiday",
      "DTSTART;VALUE=DATE:20261224",
      "DTEND;VALUE=DATE:20261227",
      "SUMMARY:Christmas break",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      {
        externalEventId: "holiday",
        title: "Christmas break",
        startsAt: "2026-12-24T00:00:00.000Z",
        endsAt: "2026-12-27T00:00:00.000Z",
        allDay: true,
        timezone: "UTC",
      },
    ],
  },
  {
    behavior: "hides the details of private events behind a translatable placeholder",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:private",
      "DTSTART:20261210T080000Z",
      "DTEND:20261210T090000Z",
      "CLASS:PRIVATE",
      "SUMMARY:Salary review",
      "DESCRIPTION:Confidential notes",
      "LOCATION:Room 1",
      "URL:https://example.com/private",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      {
        externalEventId: "private",
        titlePlaceholder: CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.PRIVATE,
        description: null,
        location: null,
        webLink: null,
      },
    ],
  },
  {
    behavior: "marks events without a title with a translatable placeholder",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:untitled",
      "DTSTART:20261210T080000Z",
      "DTEND:20261210T090000Z",
      "LOCATION:Room 2",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      {
        externalEventId: "untitled",
        titlePlaceholder: CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.UNTITLED,
        location: "Room 2",
      },
    ],
  },
  {
    behavior: "keeps the feed's own title without a placeholder",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:titled",
      "DTSTART:20261210T080000Z",
      "DTEND:20261210T090000Z",
      "SUMMARY:Board meeting",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [{ title: "Board meeting", titlePlaceholder: null }],
  },
  {
    behavior:
      "keeps repeating events in an undefined time zone east of UTC that start just before the window ends",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:tokyo",
      "DTSTART;TZID=Asia/Tokyo:20270602T050000",
      "DTEND;TZID=Asia/Tokyo:20270602T060000",
      "RRULE:FREQ=WEEKLY;COUNT=2",
      "SUMMARY:Tokyo sync",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      { startsAt: "2027-06-01T20:00:00.000Z", timezone: "Asia/Tokyo" },
      { startsAt: "2027-06-08T20:00:00.000Z", timezone: "Asia/Tokyo" },
    ],
  },
  {
    behavior: "drops cancelled events and events outside the sync window",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:cancelled",
      "DTSTART:20261211T080000Z",
      "DTEND:20261211T090000Z",
      "STATUS:CANCELLED",
      "SUMMARY:Gone",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:old",
      "DTSTART:20200101T080000Z",
      "DTEND:20200101T090000Z",
      "SUMMARY:Too old",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [],
  },
  {
    behavior: "shows an occurrence moved into the window from beyond its end",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:monthly",
      "DTSTART:20270520T100000Z",
      "DTEND:20270520T110000Z",
      "RRULE:FREQ=MONTHLY;COUNT=2",
      "SUMMARY:Monthly",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:monthly",
      "RECURRENCE-ID:20270620T100000Z",
      "DTSTART:20270601T120000Z",
      "DTEND:20270601T130000Z",
      "SUMMARY:Moved in",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      { title: "Monthly", startsAt: "2027-05-20T10:00:00.000Z" },
      { title: "Moved in", startsAt: "2027-06-01T12:00:00.000Z" },
    ],
  },
  {
    behavior: "replaces a single event with its override",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:single",
      "DTSTART:20261210T100000Z",
      "DTEND:20261210T110000Z",
      "SUMMARY:Original",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:single",
      "RECURRENCE-ID:20261210T100000Z",
      "DTSTART:20261211T150000Z",
      "DTEND:20261211T160000Z",
      "SUMMARY:Moved",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [{ title: "Moved", startsAt: "2026-12-11T15:00:00.000Z" }],
  },
  {
    behavior: "keeps one event when the feed repeats the same occurrence",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:duplicate",
      "RECURRENCE-ID:20261210T100000Z",
      "DTSTART:20261210T100000Z",
      "DTEND:20261210T110000Z",
      "SUMMARY:First copy",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:duplicate",
      "RECURRENCE-ID:20261210T100000Z",
      "DTSTART:20261210T100000Z",
      "DTEND:20261210T110000Z",
      "SUMMARY:Second copy",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [{ title: "Second copy" }],
  },
  {
    behavior: "converts a known time zone the feed does not define",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:warsaw",
      "DTSTART;TZID=Europe/Warsaw:20261210T090000",
      "DTEND;TZID=Europe/Warsaw:20261210T100000",
      "SUMMARY:Warsaw meeting",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [
      {
        startsAt: "2026-12-10T08:00:00.000Z",
        endsAt: "2026-12-10T09:00:00.000Z",
        timezone: "Europe/Warsaw",
      },
    ],
  },
  {
    behavior: "reads times in an unknown time zone as UTC",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:unknown-zone",
      "DTSTART;TZID=Custom Office Time:20261210T090000",
      "DTEND;TZID=Custom Office Time:20261210T100000",
      "SUMMARY:Unknown zone",
      "END:VEVENT",
    ].join("\n"),
    expectedEvents: [{ startsAt: "2026-12-10T09:00:00.000Z", timezone: "UTC" }],
  },
] as const;

export const LONG_RUNNING_SERIES_CASES = [
  {
    behavior: "an hourly series started years ago",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:hourly",
      "DTSTART:20230101T090000Z",
      "DTEND:20230101T091500Z",
      "RRULE:FREQ=HOURLY",
      "SUMMARY:Hourly check-in",
      "END:VEVENT",
    ].join("\n"),
    expectedCount: 5_088,
    expectedFirstStart: "2026-11-09T00:00:00.000Z",
  },
  {
    behavior: "a weekday series started in 2015",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:standup",
      "DTSTART:20150105T090000Z",
      "DTEND:20150105T091500Z",
      "RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR",
      "SUMMARY:Standup",
      "END:VEVENT",
    ].join("\n"),
    expectedCount: 152,
    expectedFirstStart: "2026-11-09T09:00:00.000Z",
  },
  {
    behavior: "a counted weekly series started in 2024",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:counted",
      "DTSTART:20240101T090000Z",
      "DTEND:20240101T100000Z",
      "RRULE:FREQ=WEEKLY;COUNT=200",
      "SUMMARY:Counted",
      "END:VEVENT",
    ].join("\n"),
    expectedCount: 31,
    expectedFirstStart: "2026-11-09T09:00:00.000Z",
  },
] as const;

export const INVALID_FEED_CASES = [
  {
    problem: "is an HTML page",
    feedContent: "<html><body>Sign in to Google</body></html>",
  },
  {
    problem: "has an unknown recurrence frequency",
    feedContent: [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:broken",
      "DTSTART:20261210T090000Z",
      "DTEND:20261210T100000Z",
      "RRULE:FREQ=BOGUS",
      "SUMMARY:Broken",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n"),
  },
] as const;

export const INVALID_FEED_ERROR_CODE = CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_INVALID;

export const TOO_LARGE_FEED_CASES = [
  {
    problem: "repeats every minute across the whole window",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:every-minute",
      "DTSTART:20261101T000000Z",
      "DTEND:20261101T000100Z",
      "RRULE:FREQ=MINUTELY",
      "SUMMARY:Every minute",
      "END:VEVENT",
    ].join("\n"),
  },
  {
    problem: "repeats every five minutes for half a year",
    calendarBody: [
      "BEGIN:VEVENT",
      "UID:every-five-minutes",
      "DTSTART:20261110T000000Z",
      "DTEND:20261110T000500Z",
      "RRULE:FREQ=MINUTELY;INTERVAL=5;UNTIL=20270501T000000Z",
      "SUMMARY:Every five minutes",
      "END:VEVENT",
    ].join("\n"),
  },
] as const;

export const TOO_LARGE_FEED_ERROR_CODE = CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_TOO_LARGE;

export const BOGUS_BERLIN_FEED_BODY = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Berlin",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0500",
  "TZOFFSETTO:+0500",
  "DTSTART:19700101T000000",
  "END:STANDARD",
  "END:VTIMEZONE",
  "BEGIN:VEVENT",
  "UID:bogus",
  "DTSTART;TZID=Europe/Berlin:20261210T090000",
  "DTEND;TZID=Europe/Berlin:20261210T100000",
  "SUMMARY:Bogus Berlin",
  "END:VEVENT",
].join("\n");

export const BERLIN_WITHOUT_DEFINITION_FEED_BODY = [
  "BEGIN:VEVENT",
  "UID:berlin",
  "DTSTART;TZID=Europe/Berlin:20261210T090000",
  "DTEND;TZID=Europe/Berlin:20261210T100000",
  "SUMMARY:Berlin meeting",
  "END:VEVENT",
].join("\n");

export const BERLIN_MEETING_START = "2026-12-10T08:00:00.000Z";
