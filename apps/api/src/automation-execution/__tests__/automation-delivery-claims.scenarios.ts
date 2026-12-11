import { AUTOMATION_EMAIL_DELIVERY_STATUSES, AUTOMATION_RUN_STATUSES } from "@repo/shared";

import { AUTOMATION_EMAIL_DELIVERY_REASON_CODES } from "../automation-execution.constants";

export const EMAIL_TEMPLATE_KINDS = {
  BUILT_IN: "built-in",
  CUSTOM: "custom",
} as const;

export const FIRST_EMAIL_CHANGES = {
  QUEUED_AGAINST_EARLIER_PUBLICATION: "queued against an earlier publication",
  STEP_REMOVED_FROM_WORKFLOW: "step removed from the workflow",
  ATTEMPTS_USED_UP: "attempts used up",
} as const;

export const SEQUENCE_CLAIM_CASES = [
  {
    situation: "it was queued against an earlier built-in template",
    template: EMAIL_TEMPLATE_KINDS.BUILT_IN,
    change: FIRST_EMAIL_CHANGES.QUEUED_AGAINST_EARLIER_PUBLICATION,
    firstEmail: {
      status: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
      reasonCode: AUTOMATION_EMAIL_DELIVERY_REASON_CODES.TEMPLATE_CHANGED,
    },
    nextEmailStatus: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
    runStatus: AUTOMATION_RUN_STATUSES.CANCELLED,
    sentEmailCount: 0,
  },
  {
    situation: "it was queued against an earlier custom template publication",
    template: EMAIL_TEMPLATE_KINDS.CUSTOM,
    change: FIRST_EMAIL_CHANGES.QUEUED_AGAINST_EARLIER_PUBLICATION,
    firstEmail: {
      status: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
      reasonCode: AUTOMATION_EMAIL_DELIVERY_REASON_CODES.TEMPLATE_CHANGED,
    },
    nextEmailStatus: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
    runStatus: AUTOMATION_RUN_STATUSES.CANCELLED,
    sentEmailCount: 0,
  },
  {
    situation: "its step is no longer part of the live workflow",
    template: EMAIL_TEMPLATE_KINDS.BUILT_IN,
    change: FIRST_EMAIL_CHANGES.STEP_REMOVED_FROM_WORKFLOW,
    firstEmail: {
      status: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
      reasonCode: AUTOMATION_EMAIL_DELIVERY_REASON_CODES.STEP_UNAVAILABLE,
    },
    nextEmailStatus: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
    runStatus: AUTOMATION_RUN_STATUSES.CANCELLED,
    sentEmailCount: 0,
  },
  {
    situation: "it already used every sending attempt",
    template: EMAIL_TEMPLATE_KINDS.BUILT_IN,
    change: FIRST_EMAIL_CHANGES.ATTEMPTS_USED_UP,
    firstEmail: {
      status: AUTOMATION_EMAIL_DELIVERY_STATUSES.FAILED,
      reasonCode: AUTOMATION_EMAIL_DELIVERY_REASON_CODES.ATTEMPTS_EXHAUSTED,
    },
    nextEmailStatus: AUTOMATION_EMAIL_DELIVERY_STATUSES.SUCCEEDED,
    runStatus: AUTOMATION_RUN_STATUSES.WARNINGS,
    sentEmailCount: 1,
  },
] as const;

export const QUEUE_JOB_STATES = {
  STILL_RUNNING: "still running",
  LOST: "lost",
} as const;

export const INTERRUPTED_DELIVERY_CASES = [
  {
    situation: "its queue job is still running",
    queueJob: QUEUE_JOB_STATES.STILL_RUNNING,
    expected: { status: AUTOMATION_EMAIL_DELIVERY_STATUSES.PROCESSING, reasonCode: null },
    jobState: "active",
  },
  {
    situation: "its queue job was lost",
    queueJob: QUEUE_JOB_STATES.LOST,
    expected: {
      status: AUTOMATION_EMAIL_DELIVERY_STATUSES.RETRYING,
      reasonCode: AUTOMATION_EMAIL_DELIVERY_REASON_CODES.INTERRUPTED_DELIVERY,
    },
    jobState: "waiting",
  },
] as const;
