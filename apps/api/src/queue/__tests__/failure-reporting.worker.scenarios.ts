import { QUEUE_NAMES } from "src/queue/queue.types";

/** Keeps the test jobs apart from the application's queues of the same name. */
export const QUEUE_PREFIX = "failure-reporting-test";

export const PUBLIC_QUEUE_NAME = QUEUE_NAMES.GOOGLE_CALENDAR_SYNC;

export const PRIVATE_QUEUE_NAME = QUEUE_NAMES.AUTOMATION_EMAIL;

export const JOB_NAME = "deliver";

export const TOTAL_ATTEMPTS = 2;

export const PRIVATE_JOB_DATA = {
  tenantId: "3f0c2f0e-6c0b-4b3e-9d55-0a4c1f0f7a10",
  recipient: "job-recipient@example.com",
};

export const PRIVATE_ERROR_MESSAGE = "Mailbox error-recipient@example.com rejected the message";
