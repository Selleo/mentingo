import { ANNOUNCEMENT_STATUSES, SUPPORTED_LANGUAGES } from "@repo/shared";

export const INBOX_ANNOUNCEMENTS = {
  ROADMAP_PLAN: "roadmap plan",
  OFFICE_CLOSURE: "office closure",
  HOLIDAY_PARTY: "holiday party",
} as const;

export const INBOX_ANNOUNCEMENT_CONTENT = {
  [INBOX_ANNOUNCEMENTS.ROADMAP_PLAN]: {
    title: {
      [SUPPORTED_LANGUAGES.EN]: "Quarterly roadmap",
      [SUPPORTED_LANGUAGES.PL]: "Plan kwartalny",
    },
    content: {
      [SUPPORTED_LANGUAGES.EN]: "Budget review",
      [SUPPORTED_LANGUAGES.PL]: "Przeglad budzetu",
    },
    hoursAgo: 3,
    isRead: true,
  },
  [INBOX_ANNOUNCEMENTS.OFFICE_CLOSURE]: {
    title: {
      [SUPPORTED_LANGUAGES.EN]: "Office closure",
      [SUPPORTED_LANGUAGES.PL]: "Zamkniecie biura",
    },
    content: {
      [SUPPORTED_LANGUAGES.EN]: "Roadmap workshop moved",
      [SUPPORTED_LANGUAGES.PL]: "Warsztat przeniesiony",
    },
    hoursAgo: 2,
    isRead: false,
  },
  [INBOX_ANNOUNCEMENTS.HOLIDAY_PARTY]: {
    title: {
      [SUPPORTED_LANGUAGES.EN]: "Holiday party",
      [SUPPORTED_LANGUAGES.PL]: "Impreza swiateczna",
    },
    content: {
      [SUPPORTED_LANGUAGES.EN]: "Snacks provided",
      [SUPPORTED_LANGUAGES.PL]: "Przekaski zapewnione",
    },
    hoursAgo: 1,
    isRead: false,
  },
} as const;

/** Expected announcements are listed newest first, the order the inbox returns them in. */
export const INBOX_FILTER_SCENARIOS = [
  {
    filter: "title",
    query: { title: "roadmap" },
    expected: [INBOX_ANNOUNCEMENTS.ROADMAP_PLAN],
  },
  {
    filter: "content",
    query: { content: "roadmap" },
    expected: [INBOX_ANNOUNCEMENTS.OFFICE_CLOSURE],
  },
  {
    filter: "case-insensitive search over title and content",
    query: { search: "ROADMAP" },
    expected: [INBOX_ANNOUNCEMENTS.OFFICE_CLOSURE, INBOX_ANNOUNCEMENTS.ROADMAP_PLAN],
  },
  {
    filter: "read state",
    query: { isRead: "true" },
    expected: [INBOX_ANNOUNCEMENTS.ROADMAP_PLAN],
  },
  {
    filter: "unread state",
    query: { isRead: "false" },
    expected: [INBOX_ANNOUNCEMENTS.HOLIDAY_PARTY, INBOX_ANNOUNCEMENTS.OFFICE_CLOSURE],
  },
  {
    filter: "search combined with unread state",
    query: { search: "roadmap", isRead: "false" },
    expected: [INBOX_ANNOUNCEMENTS.OFFICE_CLOSURE],
  },
  {
    filter: "search across every translation when no language is requested",
    query: { search: "kwartalny" },
    expected: [INBOX_ANNOUNCEMENTS.ROADMAP_PLAN],
  },
  {
    filter: "search limited to the requested language",
    query: { search: "kwartalny", language: SUPPORTED_LANGUAGES.EN },
    expected: [],
  },
] as const;

export const ANY_STATUS = "any";

export const LISTING_VIEWERS = {
  AUTHOR: "author",
  STUDENT: "student",
} as const;

export const MANAGED_ANNOUNCEMENTS = {
  PUBLISHED: "published",
  SCHEDULED: "scheduled",
} as const;

/** Expected announcements are listed newest first; the scheduled one is created last. */
export const MANAGEMENT_STATUS_SCENARIOS = [
  {
    viewer: LISTING_VIEWERS.AUTHOR,
    status: ANNOUNCEMENT_STATUSES.SCHEDULED,
    expected: [MANAGED_ANNOUNCEMENTS.SCHEDULED],
  },
  {
    viewer: LISTING_VIEWERS.AUTHOR,
    status: ANNOUNCEMENT_STATUSES.PUBLISHED,
    expected: [MANAGED_ANNOUNCEMENTS.PUBLISHED],
  },
  {
    viewer: LISTING_VIEWERS.AUTHOR,
    status: ANY_STATUS,
    expected: [MANAGED_ANNOUNCEMENTS.SCHEDULED, MANAGED_ANNOUNCEMENTS.PUBLISHED],
  },
  {
    viewer: LISTING_VIEWERS.STUDENT,
    status: ANY_STATUS,
    expected: [MANAGED_ANNOUNCEMENTS.PUBLISHED],
  },
  {
    viewer: LISTING_VIEWERS.STUDENT,
    status: ANNOUNCEMENT_STATUSES.SCHEDULED,
    expected: [],
  },
] as const;

export const PAGED_ENDPOINTS = [
  { listing: "inbox", endpoint: "/api/announcements/user/me" },
  { listing: "announcement list", endpoint: "/api/announcements" },
] as const;
