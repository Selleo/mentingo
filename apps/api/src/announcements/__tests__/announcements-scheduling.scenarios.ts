import { ANNOUNCEMENT_STATUSES } from "@repo/shared";

export const INVALID_SCHEDULES = {
  IN_THE_PAST: "in the past",
  OFF_THE_FIVE_MINUTE_STEP: "off the five-minute step",
} as const;

export const INVALID_SCHEDULE_SCENARIOS = [
  {
    schedule: INVALID_SCHEDULES.IN_THE_PAST,
    expectedMessage: "announcements.toast.scheduleInPast",
  },
  {
    schedule: INVALID_SCHEDULES.OFF_THE_FIVE_MINUTE_STEP,
    expectedMessage: "announcements.toast.invalidScheduleStep",
  },
] as const;

export const EXISTING_SOURCE_ANNOUNCEMENTS = {
  NONE: "no",
  PENDING: "a pending",
  PUBLISHED: "an already published",
} as const;

export const SOURCE_SCHEDULES = {
  LATER: "for later",
  DUE: "for a time that has passed",
  NONE: "without a time",
} as const;

export const ORIGINAL_SOURCE_TITLE = "Session starts soon";
export const UPDATED_SOURCE_TITLE = "Session moved";

/**
 * Expected rows are the source's announcements in creation order; `isOriginal` marks the row that
 * existed before the source was rescheduled.
 */
export const SOURCE_RESCHEDULE_SCENARIOS = [
  {
    existing: EXISTING_SOURCE_ANNOUNCEMENTS.PENDING,
    schedule: SOURCE_SCHEDULES.LATER,
    outcome: "updates the pending announcement in place",
    expectedRows: [
      {
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        isDeleted: false,
        title: UPDATED_SOURCE_TITLE,
        isOriginal: true,
      },
    ],
  },
  {
    existing: EXISTING_SOURCE_ANNOUNCEMENTS.NONE,
    schedule: SOURCE_SCHEDULES.LATER,
    outcome: "schedules a new announcement",
    expectedRows: [
      {
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        isDeleted: false,
        title: UPDATED_SOURCE_TITLE,
        isOriginal: false,
      },
    ],
  },
  {
    existing: EXISTING_SOURCE_ANNOUNCEMENTS.PENDING,
    schedule: SOURCE_SCHEDULES.DUE,
    outcome: "cancels the pending announcement and publishes a new one",
    expectedRows: [
      {
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        isDeleted: true,
        title: ORIGINAL_SOURCE_TITLE,
        isOriginal: true,
      },
      {
        status: ANNOUNCEMENT_STATUSES.PUBLISHED,
        isDeleted: false,
        title: UPDATED_SOURCE_TITLE,
        isOriginal: false,
      },
    ],
  },
  {
    existing: EXISTING_SOURCE_ANNOUNCEMENTS.PENDING,
    schedule: SOURCE_SCHEDULES.NONE,
    outcome: "cancels the pending announcement and publishes a new one",
    expectedRows: [
      {
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        isDeleted: true,
        title: ORIGINAL_SOURCE_TITLE,
        isOriginal: true,
      },
      {
        status: ANNOUNCEMENT_STATUSES.PUBLISHED,
        isDeleted: false,
        title: UPDATED_SOURCE_TITLE,
        isOriginal: false,
      },
    ],
  },
  {
    existing: EXISTING_SOURCE_ANNOUNCEMENTS.PUBLISHED,
    schedule: SOURCE_SCHEDULES.LATER,
    outcome: "keeps the published announcement and schedules a new one",
    expectedRows: [
      {
        status: ANNOUNCEMENT_STATUSES.PUBLISHED,
        isDeleted: false,
        title: ORIGINAL_SOURCE_TITLE,
        isOriginal: true,
      },
      {
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        isDeleted: false,
        title: UPDATED_SOURCE_TITLE,
        isOriginal: false,
      },
    ],
  },
] as const;
