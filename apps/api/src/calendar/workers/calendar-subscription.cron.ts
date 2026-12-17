import { Injectable } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { processInBatches } from "src/common/utils/processInBatches";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CalendarSubscriptionRepository } from "../repositories/calendar-subscription.repository";
import { CalendarSubscriptionSyncQueueService } from "../services/calendar-subscription-sync-queue.service";
import { CALENDAR_SUBSCRIPTION_SYNC_REASONS } from "../types/calendar-subscription.types";

const CALENDAR_SUBSCRIPTION_ENQUEUE_BATCH_SIZE = 25;

@Injectable()
export class CalendarSubscriptionCron {
  constructor(
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly calendarSubscriptionRepository: CalendarSubscriptionRepository,
    private readonly calendarSubscriptionSyncQueueService: CalendarSubscriptionSyncQueueService,
  ) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  async refreshCalendarSubscriptions() {
    await this.tenantDbRunnerService.runForEachTenant(async (tenantId) => {
      const subscriptions = await this.calendarSubscriptionRepository.listSubscriptions();

      await processInBatches(
        subscriptions,
        (subscription) =>
          this.calendarSubscriptionSyncQueueService.enqueueSubscriptionSync({
            tenantId,
            subscriptionId: subscription.id,
            reason: CALENDAR_SUBSCRIPTION_SYNC_REASONS.SCHEDULED,
          }),
        { batchSize: CALENDAR_SUBSCRIPTION_ENQUEUE_BATCH_SIZE },
      );
    });
  }
}
