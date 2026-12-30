import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { calendarSubscriptionSyncJobSchema } from "../schemas/calendar-subscription-sync-job.schema";
import { CalendarSubscriptionSyncService } from "../services/calendar-subscription-sync.service";

import type { CalendarSubscriptionSyncJobData } from "../schemas/calendar-subscription-sync-job.schema";

@Injectable()
export class CalendarSubscriptionSyncWorker implements OnModuleDestroy {
  private readonly worker: FailureReportingWorker<CalendarSubscriptionSyncJobData>;

  constructor(
    queueService: QueueService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly calendarSubscriptionSyncService: CalendarSubscriptionSyncService,
  ) {
    this.worker = new FailureReportingWorker<CalendarSubscriptionSyncJobData>(
      QUEUE_NAMES.CALENDAR_SUBSCRIPTION_SYNC,
      (job) => this.synchronizeCalendarSubscription(job.id, job.data),
      {
        connection: queueService.getConnection(),
        concurrency: process.env.NODE_ENV === "test" ? 1 : 3,
      },
    );
  }

  private async synchronizeCalendarSubscription(
    jobId: string | undefined,
    jobData: CalendarSubscriptionSyncJobData,
  ) {
    if (!Value.Check(calendarSubscriptionSyncJobSchema, jobData)) {
      throw new Error(`Invalid calendar subscription sync job data in job ${jobId}`);
    }

    return this.tenantDbRunnerService.runWithTenant(jobData.tenantId, () =>
      this.calendarSubscriptionSyncService.synchronizeSubscription(jobData.subscriptionId),
    );
  }

  async onModuleDestroy() {
    await this.worker.close();
  }
}
