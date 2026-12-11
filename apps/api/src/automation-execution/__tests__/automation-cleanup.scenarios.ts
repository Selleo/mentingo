import { AUTOMATION_RUN_RETENTION_DAYS } from "@repo/shared";

import { NOTIFICATION_ACCOUNT_ACTION_INTENT_RETENTION_DAYS } from "../automation-execution.constants";

export const CLEANUP_OUTCOMES = {
  KEEPS: "keeps",
  REMOVES: "removes",
} as const;

export const ACCOUNT_LINK_USAGES = {
  UNUSED: "unused",
  WAITING_IN_UNDISPATCHED_NOTIFICATION: "waiting in an undispatched notification",
  WAITING_IN_QUEUED_EMAIL: "waiting in a queued email",
  SENT: "sent",
} as const;

export const ACCOUNT_LINK_RETENTION_CASES = [
  {
    situation: "nobody used it within the retention period",
    usage: ACCOUNT_LINK_USAGES.UNUSED,
    ageInDays: NOTIFICATION_ACCOUNT_ACTION_INTENT_RETENTION_DAYS + 1,
    cleanup: CLEANUP_OUTCOMES.REMOVES,
  },
  {
    situation: "it was requested recently",
    usage: ACCOUNT_LINK_USAGES.UNUSED,
    ageInDays: NOTIFICATION_ACCOUNT_ACTION_INTENT_RETENTION_DAYS - 1,
    cleanup: CLEANUP_OUTCOMES.KEEPS,
  },
  {
    situation: "its notification has not been dispatched yet",
    usage: ACCOUNT_LINK_USAGES.WAITING_IN_UNDISPATCHED_NOTIFICATION,
    ageInDays: NOTIFICATION_ACCOUNT_ACTION_INTENT_RETENTION_DAYS + 1,
    cleanup: CLEANUP_OUTCOMES.KEEPS,
  },
  {
    situation: "its email is still queued",
    usage: ACCOUNT_LINK_USAGES.WAITING_IN_QUEUED_EMAIL,
    ageInDays: NOTIFICATION_ACCOUNT_ACTION_INTENT_RETENTION_DAYS + 1,
    cleanup: CLEANUP_OUTCOMES.KEEPS,
  },
  {
    situation: "its email was sent",
    usage: ACCOUNT_LINK_USAGES.SENT,
    ageInDays: NOTIFICATION_ACCOUNT_ACTION_INTENT_RETENTION_DAYS + 1,
    cleanup: CLEANUP_OUTCOMES.REMOVES,
  },
] as const;

export const RESET_EMAIL_OUTCOMES = {
  SENT: "sent",
  AWAITING_RETRY: "awaiting a retry",
} as const;

export const RESET_LINK_TOKEN_CASES = [
  { outcome: RESET_EMAIL_OUTCOMES.SENT, cleanup: CLEANUP_OUTCOMES.REMOVES, sentEmailCount: 1 },
  {
    outcome: RESET_EMAIL_OUTCOMES.AWAITING_RETRY,
    cleanup: CLEANUP_OUTCOMES.KEEPS,
    sentEmailCount: 0,
  },
] as const;

export const RUN_PROGRESS = {
  FINISHED: "finished",
  STILL_SENDING: "still sending",
} as const;

export const RUN_RETENTION_CASES = [
  {
    situation: "it finished before the retention period",
    progress: RUN_PROGRESS.FINISHED,
    ageInDays: AUTOMATION_RUN_RETENTION_DAYS + 1,
    cleanup: CLEANUP_OUTCOMES.REMOVES,
  },
  {
    situation: "it finished within the retention period",
    progress: RUN_PROGRESS.FINISHED,
    ageInDays: AUTOMATION_RUN_RETENTION_DAYS - 1,
    cleanup: CLEANUP_OUTCOMES.KEEPS,
  },
  {
    situation: "it started before the retention period but is still sending",
    progress: RUN_PROGRESS.STILL_SENDING,
    ageInDays: AUTOMATION_RUN_RETENTION_DAYS + 1,
    cleanup: CLEANUP_OUTCOMES.KEEPS,
  },
] as const;
