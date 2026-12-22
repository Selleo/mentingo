import {
  CALENDAR_SUBSCRIPTION_ERROR_CODES,
  CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
} from "@repo/shared";

export const SECRET_FEED_TOKEN = "private-5e1c7a9b2d4f";

export const FEED_URLS = {
  COMPANY: `https://calendar.google.com/calendar/ical/company%40group.calendar.google.com/${SECRET_FEED_TOKEN}/basic.ics`,
  TEAM: "https://calendar.google.com/calendar/ical/team%40group.calendar.google.com/private-team/basic.ics",
  UNSERVED: "https://calendar.example.com/unserved.ics",
} as const;

export const FEED_HOST = "calendar.google.com";

export const COMPANY_FEED_EVENTS = [
  { uid: "all-hands", title: "All hands", startsInDays: 3 },
  { uid: "office-closed", title: "Office closed", startsInDays: 10 },
] as const;

export const TEAM_FEED_EVENTS = [
  { uid: "team-retro", title: "Team retro", startsInDays: 5 },
] as const;

export const COMPANY_EVENT_TITLES = COMPANY_FEED_EVENTS.map(({ title }) => title);

export const TEAM_EVENT_TITLES = TEAM_FEED_EVENTS.map(({ title }) => title);

export const DEFAULT_COLOR = "#039BE5";

export const PERSONAL_COLOR = "#8E24AA";

export const UNKNOWN_USER_ID = "00000000-0000-4000-8000-000000000001";

export const VIEWERS = {
  GROUP_MEMBER: "groupMember",
  TARGETED_PERSON: "targetedPerson",
  OUTSIDER: "outsider",
} as const;

export type Viewer = (typeof VIEWERS)[keyof typeof VIEWERS];

export const AUDIENCE_CASES = [
  {
    audience: "everyone",
    visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE,
    viewer: VIEWERS.OUTSIDER,
    seesCalendar: true,
  },
  {
    audience: "a group",
    visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS,
    viewer: VIEWERS.GROUP_MEMBER,
    seesCalendar: true,
  },
  {
    audience: "a group",
    visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS,
    viewer: VIEWERS.OUTSIDER,
    seesCalendar: false,
  },
  {
    audience: "specific people",
    visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS,
    viewer: VIEWERS.TARGETED_PERSON,
    seesCalendar: true,
  },
  {
    audience: "specific people",
    visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS,
    viewer: VIEWERS.GROUP_MEMBER,
    seesCalendar: false,
  },
] as const;

export const INVALID_SUBSCRIPTION_CASES = [
  {
    problem: "the address is not https",
    override: { feedUrl: "http://calendar.google.com/calendar/ical/basic.ics" },
    message: "calendarSubscription.errors.invalidFeedUrl",
  },
  {
    problem: "the address points to a private network",
    override: { feedUrl: "https://127.0.0.1/calendar.ics" },
    message: "calendarSubscription.errors.invalidFeedUrl",
  },
  {
    problem: "a group audience names no groups",
    override: { visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS, groupIds: [] },
    message: "calendarSubscription.errors.targetsRequired",
  },
  {
    problem: "a person audience names someone who does not exist",
    override: {
      visibilityScope: CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS,
      userIds: [UNKNOWN_USER_ID],
    },
    message: "calendarSubscription.errors.targetNotFound",
  },
  {
    problem: "the name is only whitespace",
    override: { name: "   " },
    message: null,
  },
] as const;

export const SYNC_FAILURE_CASES = [
  {
    problem: "cannot be reached",
    feedUrl: FEED_URLS.UNSERVED,
    feedContent: null,
    errorCode: CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_UNREACHABLE,
  },
  {
    problem: "does not contain iCalendar data",
    feedUrl: FEED_URLS.TEAM,
    feedContent: "<html><body>Sign in to Google</body></html>",
    errorCode: CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_INVALID,
  },
] as const;

export const OVERSIZED_FEED_EVENTS = [
  {
    uid: "every-minute",
    title: "Every minute",
    startsInDays: 1,
    recurrenceRule: "FREQ=MINUTELY",
  },
] as const;

export const PRIVATE_FEED_EVENT = {
  uid: "salary-review",
  title: "Salary review",
  startsInDays: 4,
  isPrivate: true,
} as const;

export const PRIVATE_TITLE_PLACEHOLDER = CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.PRIVATE;

export const FEED_TOO_LARGE_ERROR_CODE = CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_TOO_LARGE;
