export const ACCEPTED_FEED_URL_CASES = [
  {
    kind: "a Google secret iCal address",
    rawFeedUrl:
      "https://calendar.google.com/calendar/ical/team%40group.calendar.google.com/private-abc/basic.ics",
    expectedFeedUrl:
      "https://calendar.google.com/calendar/ical/team%40group.calendar.google.com/private-abc/basic.ics",
  },
  {
    kind: "a webcal:// subscription link",
    rawFeedUrl: "webcal://calendar.example.com/team.ics",
    expectedFeedUrl: "https://calendar.example.com/team.ics",
  },
  {
    kind: "an address with surrounding whitespace",
    rawFeedUrl: "  https://calendar.example.com/team.ics  ",
    expectedFeedUrl: "https://calendar.example.com/team.ics",
  },
] as const;

export const REJECTED_FEED_URL_CASES = [
  { kind: "plain http", rawFeedUrl: "http://calendar.example.com/team.ics" },
  { kind: "localhost", rawFeedUrl: "https://localhost/team.ics" },
  { kind: "a loopback address", rawFeedUrl: "https://127.0.0.1/team.ics" },
  { kind: "a private network address", rawFeedUrl: "https://10.0.0.5/team.ics" },
  { kind: "a cloud metadata address", rawFeedUrl: "https://169.254.169.254/latest/meta-data" },
  { kind: "an internal host name", rawFeedUrl: "https://calendar.internal/team.ics" },
  { kind: "embedded credentials", rawFeedUrl: "https://user:secret@calendar.example.com/team.ics" },
  { kind: "a non-default port", rawFeedUrl: "https://calendar.example.com:8443/team.ics" },
  { kind: "a file address", rawFeedUrl: "file:///etc/passwd" },
  { kind: "text that is not an address", rawFeedUrl: "my company calendar" },
] as const;
