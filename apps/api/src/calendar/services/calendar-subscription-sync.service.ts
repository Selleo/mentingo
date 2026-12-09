import crypto from "node:crypto";

import { Injectable, Logger } from "@nestjs/common";
import { CALENDAR_SUBSCRIPTION_ERROR_CODES, CALENDAR_SUBSCRIPTION_STATUSES } from "@repo/shared";
import { match } from "ts-pattern";

import { CalendarFeedClient, CalendarFeedError } from "../clients/calendar-feed.client";
import { mapCalendarFeedToEvents } from "../mappers/calendar-feed.mapper";
import { CalendarSubscriptionRepository } from "../repositories/calendar-subscription.repository";
import { buildCalendarSyncWindow } from "../utils/calendar-sync.utils";

import { CalendarTokenEncryptionService } from "./calendar-token-encryption.service";

import type {
  CalendarEventTimeRange,
  CalendarSubscription,
} from "../types/calendar-subscription.types";
import type { UUIDType } from "src/common";

@Injectable()
export class CalendarSubscriptionSyncService {
  private readonly logger = new Logger(CalendarSubscriptionSyncService.name);

  constructor(
    private readonly calendarSubscriptionRepository: CalendarSubscriptionRepository,
    private readonly calendarFeedClient: CalendarFeedClient,
    private readonly calendarTokenEncryptionService: CalendarTokenEncryptionService,
  ) {}

  /** Downloads the subscription's feed and mirrors its occurrences into the shared calendar events. */
  async synchronizeSubscription(subscriptionId: UUIDType) {
    const subscription =
      await this.calendarSubscriptionRepository.getSubscriptionById(subscriptionId);
    if (!subscription) return;

    const syncStartedAt = new Date().toISOString();
    await this.calendarSubscriptionRepository.updateSubscription(subscription.id, {
      status: CALENDAR_SUBSCRIPTION_STATUSES.SYNCING,
      lastSyncAttemptAt: syncStartedAt,
    });

    try {
      const feedUrl = this.calendarTokenEncryptionService.decryptSecret(
        subscription.encryptedFeedUrl,
      );
      const feedContent = await this.calendarFeedClient.downloadFeed(feedUrl);
      const syncWindow = buildCalendarSyncWindow();
      const feedContentHash = this.hashFeedForWindow(feedContent, syncWindow);
      const feedEvents = match(this.isFeedUnchanged(subscription, feedContentHash))
        .with(true, () => null)
        .with(false, () => mapCalendarFeedToEvents(feedContent, syncWindow))
        .exhaustive();

      await this.calendarSubscriptionRepository.completeSubscriptionSync({
        subscriptionId: subscription.id,
        syncedFeedUrlCiphertext: subscription.encryptedFeedUrl.ciphertext,
        feedEvents,
        subscriptionUpdate: {
          status: CALENDAR_SUBSCRIPTION_STATUSES.SYNCED,
          errorCode: null,
          feedContentHash,
          lastSuccessfulSyncAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      await this.markSubscriptionSyncFailed(subscription.id, error);

      if (!(error instanceof CalendarFeedError)) throw error;
    }
  }

  private async markSubscriptionSyncFailed(subscriptionId: UUIDType, error: unknown) {
    const errorCode = match(error)
      .when(
        (failure): failure is CalendarFeedError => failure instanceof CalendarFeedError,
        (feedError) => feedError.errorCode,
      )
      .otherwise(() => CALENDAR_SUBSCRIPTION_ERROR_CODES.SYNC_FAILED);

    this.logger.warn(
      `Calendar subscription ${subscriptionId} sync failed (${errorCode}): ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );

    await this.calendarSubscriptionRepository.updateSubscription(subscriptionId, {
      status: CALENDAR_SUBSCRIPTION_STATUSES.ERROR,
      errorCode,
    });
  }

  private isFeedUnchanged(subscription: CalendarSubscription, feedContentHash: string) {
    return (
      subscription.status === CALENDAR_SUBSCRIPTION_STATUSES.SYNCED &&
      subscription.feedContentHash === feedContentHash
    );
  }

  private hashFeedForWindow(feedContent: string, syncWindow: CalendarEventTimeRange) {
    const windowStartDay = syncWindow.start.slice(0, 10);

    return crypto.createHash("sha256").update(windowStartDay).update(feedContent).digest("hex");
  }
}
