import crypto from "node:crypto";

import { Injectable } from "@nestjs/common";
import { match } from "ts-pattern";

import { QUEUE_NAMES, QueueService } from "src/queue";

import { CALENDAR_SUBSCRIPTION_SYNC_REASONS } from "../types/calendar-subscription.types";

import type { CalendarSubscriptionSyncJobData } from "../schemas/calendar-subscription-sync-job.schema";

const CALENDAR_SUBSCRIPTION_SYNC_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential", delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: true,
};

@Injectable()
export class CalendarSubscriptionSyncQueueService {
  constructor(private readonly queueService: QueueService) {}

  enqueueSubscriptionSync(data: CalendarSubscriptionSyncJobData) {
    return this.queueService.enqueue(
      QUEUE_NAMES.CALENDAR_SUBSCRIPTION_SYNC,
      "synchronize-calendar-subscription",
      data,
      {
        ...CALENDAR_SUBSCRIPTION_SYNC_JOB_OPTIONS,
        jobId: this.buildSyncJobId(data),
      },
    );
  }

  /** Scheduled refreshes share one id so they never pile up; requested syncs are never swallowed by one. */
  private buildSyncJobId(data: CalendarSubscriptionSyncJobData) {
    const scheduledJobId = `calendar-subscription-sync-${data.subscriptionId}`;

    return match(data.reason)
      .with(CALENDAR_SUBSCRIPTION_SYNC_REASONS.SCHEDULED, () => scheduledJobId)
      .otherwise(() => `${scheduledJobId}-${data.reason}-${crypto.randomUUID()}`);
  }
}
