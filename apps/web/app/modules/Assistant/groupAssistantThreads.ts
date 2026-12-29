import { differenceInCalendarDays } from "date-fns";

import type { AssistantThread } from "./assistant.types";

export const ASSISTANT_THREAD_PERIODS = {
  TODAY: "today",
  LAST_7_DAYS: "last7Days",
  EARLIER: "earlier",
} as const;

type AssistantThreadPeriod =
  (typeof ASSISTANT_THREAD_PERIODS)[keyof typeof ASSISTANT_THREAD_PERIODS];

const RECENT_DAYS = 7;

const getThreadPeriod = (updatedAt: string, now: Date): AssistantThreadPeriod => {
  const daysAgo = differenceInCalendarDays(now, new Date(updatedAt));

  if (daysAgo <= 0) return ASSISTANT_THREAD_PERIODS.TODAY;
  if (daysAgo < RECENT_DAYS) return ASSISTANT_THREAD_PERIODS.LAST_7_DAYS;

  return ASSISTANT_THREAD_PERIODS.EARLIER;
};

/** Splits conversations into history periods, leaving out periods without any. */
export const groupAssistantThreads = (threads: AssistantThread[], now = new Date()) =>
  Object.values(ASSISTANT_THREAD_PERIODS)
    .map((period) => ({
      period,
      threads: threads.filter(({ updatedAt }) => getThreadPeriod(updatedAt, now) === period),
    }))
    .filter((group) => group.threads.length > 0);
