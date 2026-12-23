import * as Sentry from "@sentry/node";

import { QUEUE_NAMES } from "src/queue/queue.types";

import type { Job } from "bullmq";
import type { DeadOutboxEvent } from "src/outbox/outbox.types";

/** Their errors can quote recipients or learner content, so only the error type is reported. */
const QUEUES_WITH_PRIVATE_ERRORS: ReadonlySet<string> = new Set([
  QUEUE_NAMES.AUTOMATION_EMAIL,
  QUEUE_NAMES.EMAIL_TEMPLATE_TEST,
  QUEUE_NAMES.COMPETENCIES,
  QUEUE_NAMES.SEMANTIC_SEARCH_INDEX,
  QUEUE_NAMES.COURSE_TRANSLATION,
  QUEUE_NAMES.COURSE_AUTHORING_AUTONOMOUS,
]);

/** Reports a job that will not be retried. Job data is left out because it can be personal. */
export function reportFailedJob(queueName: string, job: Job, error: Error) {
  const hasPrivateError = QUEUES_WITH_PRIVATE_ERRORS.has(queueName);
  const reportedError = hasPrivateError
    ? new Error(`Job ${job.name} failed in queue ${queueName}: ${error.name}`)
    : error;

  Sentry.captureException(reportedError, {
    tags: { queue: queueName, job: job.name, tenantId: getJobTenantId(job) },
    extra: { jobId: job.id, attemptsMade: job.attemptsMade },
    ...(hasPrivateError && { fingerprint: [queueName, job.name, error.name] }),
  });
}

export function reportDeadOutboxEvent({ id, eventType, tenantId, lastError }: DeadOutboxEvent) {
  Sentry.captureException(new Error(`Outbox event ${eventType} is dead: ${lastError}`), {
    tags: { outboxEvent: eventType, tenantId },
    extra: { eventId: id },
    fingerprint: ["dead-outbox-event", eventType],
  });
}

function getJobTenantId(job: Job): string | undefined {
  const tenantId: unknown = job.data?.tenantId;

  return typeof tenantId === "string" ? tenantId : undefined;
}
