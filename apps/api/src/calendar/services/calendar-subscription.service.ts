import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  CALENDAR_SUBSCRIPTION_STATUSES,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
  type CalendarSubscriptionVisibilityScope,
  type SupportedLanguages,
} from "@repo/shared";
import { match } from "ts-pattern";

import { MANUAL_SYNC_COOLDOWN_MS } from "../calendar.constants";
import { CalendarSubscriptionRepository } from "../repositories/calendar-subscription.repository";
import {
  CALENDAR_SUBSCRIPTION_SYNC_REASONS,
  type CalendarEventTimeRange,
  type CalendarSubscriptionSyncReason,
  type CalendarSubscriptionTargets,
} from "../types/calendar-subscription.types";
import { parseCalendarFeedUrl } from "../utils/calendar-feed-url.utils";

import { CalendarSubscriptionSyncQueueService } from "./calendar-subscription-sync-queue.service";
import { CalendarTokenEncryptionService } from "./calendar-token-encryption.service";

import type { CalendarEventDetails } from "../schemas/calendar-event-details.schema";
import type { CalendarEventListItem } from "../schemas/calendar-event-list.schema";
import type {
  CalendarSubscriptionIdResponse,
  CalendarSubscriptionResponse,
  CreateCalendarSubscriptionBody,
  UpdateCalendarSubscriptionBody,
  UpdateCalendarSubscriptionPreferencesBody,
  VisibleCalendarSubscription,
} from "../schemas/calendar-subscription.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class CalendarSubscriptionService {
  constructor(
    private readonly calendarSubscriptionRepository: CalendarSubscriptionRepository,
    private readonly calendarSubscriptionSyncQueueService: CalendarSubscriptionSyncQueueService,
    private readonly calendarTokenEncryptionService: CalendarTokenEncryptionService,
  ) {}

  async listSubscriptions(language: SupportedLanguages): Promise<CalendarSubscriptionResponse[]> {
    const subscriptions = await this.calendarSubscriptionRepository.listSubscriptions();
    const subscriptionIds = subscriptions.map(({ id }) => id);

    const [targetGroups, targetUsers] = await Promise.all([
      this.calendarSubscriptionRepository.listTargetGroups(subscriptionIds, language),
      this.calendarSubscriptionRepository.listTargetUsers(subscriptionIds),
    ]);

    return subscriptions.map((subscription) => ({
      id: subscription.id,
      name: subscription.name,
      feedHost: subscription.feedHost,
      defaultColor: subscription.defaultColor,
      isAlwaysVisible: subscription.isAlwaysVisible,
      visibilityScope: subscription.visibilityScope,
      groups: targetGroups
        .filter((targetGroup) => targetGroup.subscriptionId === subscription.id)
        .map(({ id, name }) => ({ id, name })),
      users: targetUsers
        .filter((targetUser) => targetUser.subscriptionId === subscription.id)
        .map(({ id, fullName, email }) => ({ id, fullName, email })),
      status: subscription.status,
      errorCode: subscription.errorCode,
      lastSuccessfulSyncAt: subscription.lastSuccessfulSyncAt,
      createdAt: subscription.createdAt,
    }));
  }

  async createSubscription(
    body: CreateCalendarSubscriptionBody,
    currentUser: CurrentUserType,
  ): Promise<CalendarSubscriptionIdResponse> {
    const feedUrl = this.parseFeedUrlOrThrow(body.feedUrl);
    const targets = await this.resolveTargets(body.visibilityScope, body);

    const subscription = await this.calendarSubscriptionRepository.createSubscriptionWithTargets(
      {
        name: body.name.trim(),
        encryptedFeedUrl: this.calendarTokenEncryptionService.encryptSecret(feedUrl.toString()),
        feedHost: feedUrl.hostname,
        defaultColor: body.defaultColor,
        isAlwaysVisible: body.isAlwaysVisible,
        visibilityScope: body.visibilityScope,
        createdByUserId: currentUser.userId,
      },
      targets,
    );

    await this.enqueueSync(
      subscription.id,
      currentUser,
      CALENDAR_SUBSCRIPTION_SYNC_REASONS.CREATED,
    );

    return { id: subscription.id };
  }

  async updateSubscription(
    subscriptionId: UUIDType,
    body: UpdateCalendarSubscriptionBody,
    currentUser: CurrentUserType,
  ) {
    await this.getSubscriptionOrThrow(subscriptionId);

    const feedUrl = body.feedUrl ? this.parseFeedUrlOrThrow(body.feedUrl) : null;
    const targets = await this.resolveTargets(body.visibilityScope, body);
    const feedUpdate = match(feedUrl)
      .with(null, () => ({}))
      .otherwise((changedFeedUrl) => ({
        encryptedFeedUrl: this.calendarTokenEncryptionService.encryptSecret(
          changedFeedUrl.toString(),
        ),
        feedHost: changedFeedUrl.hostname,
        feedContentHash: null,
        status: CALENDAR_SUBSCRIPTION_STATUSES.SYNCING,
        errorCode: null,
      }));

    await this.calendarSubscriptionRepository.updateSubscriptionWithTargets(
      subscriptionId,
      {
        name: body.name.trim(),
        defaultColor: body.defaultColor,
        isAlwaysVisible: body.isAlwaysVisible,
        visibilityScope: body.visibilityScope,
        ...feedUpdate,
      },
      targets,
    );

    if (feedUrl) {
      await this.enqueueSync(
        subscriptionId,
        currentUser,
        CALENDAR_SUBSCRIPTION_SYNC_REASONS.FEED_CHANGED,
      );
    }
  }

  async deleteSubscription(subscriptionId: UUIDType) {
    await this.getSubscriptionOrThrow(subscriptionId);
    await this.calendarSubscriptionRepository.deleteSubscriptionWithEvents(subscriptionId);
  }

  async requestManualSync(subscriptionId: UUIDType, currentUser: CurrentUserType) {
    const subscription = await this.getSubscriptionOrThrow(subscriptionId);

    const isCoolingDown =
      subscription.lastSyncAttemptAt !== null &&
      Date.now() - Date.parse(subscription.lastSyncAttemptAt) < MANUAL_SYNC_COOLDOWN_MS;

    if (isCoolingDown) {
      throw new ConflictException("calendarSubscription.errors.syncCooldown");
    }

    await this.calendarSubscriptionRepository.updateSubscription(subscriptionId, {
      status: CALENDAR_SUBSCRIPTION_STATUSES.SYNCING,
      errorCode: null,
      lastSyncAttemptAt: new Date().toISOString(),
    });

    await this.enqueueSync(subscriptionId, currentUser, CALENDAR_SUBSCRIPTION_SYNC_REASONS.MANUAL);
  }

  async listVisibleSubscriptions(
    currentUser: CurrentUserType,
  ): Promise<VisibleCalendarSubscription[]> {
    return this.calendarSubscriptionRepository.listAccessibleSubscriptions(currentUser.userId);
  }

  async updatePreferences(
    subscriptionId: UUIDType,
    body: UpdateCalendarSubscriptionPreferencesBody,
    currentUser: CurrentUserType,
  ) {
    const subscription = await this.calendarSubscriptionRepository.getAccessibleSubscription(
      subscriptionId,
      currentUser.userId,
    );

    if (!subscription) {
      throw new NotFoundException("calendarSubscription.errors.notFound");
    }

    if (subscription.isAlwaysVisible && body.isVisible === false) {
      throw new BadRequestException("calendarSubscription.errors.alwaysVisible");
    }

    await this.calendarSubscriptionRepository.upsertUserPreferences(
      subscriptionId,
      currentUser.userId,
      body,
    );
  }

  async listVisibleEventsInRange(
    range: CalendarEventTimeRange,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventListItem[]> {
    return this.calendarSubscriptionRepository.listVisibleSubscribedCalendarEventsInRange(
      currentUser.userId,
      range,
      language,
    );
  }

  async getAccessibleEventDetails(
    eventId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventDetails | null> {
    return this.calendarSubscriptionRepository.getAccessibleSubscribedCalendarEvent(
      currentUser.userId,
      eventId,
      language,
    );
  }

  private async getSubscriptionOrThrow(subscriptionId: UUIDType) {
    const subscription =
      await this.calendarSubscriptionRepository.getSubscriptionById(subscriptionId);

    if (!subscription) {
      throw new NotFoundException("calendarSubscription.errors.notFound");
    }

    return subscription;
  }

  private parseFeedUrlOrThrow(rawFeedUrl: string) {
    const feedUrl = parseCalendarFeedUrl(rawFeedUrl);

    if (!feedUrl) {
      throw new BadRequestException("calendarSubscription.errors.invalidFeedUrl");
    }

    return feedUrl;
  }

  private async resolveTargets(
    visibilityScope: CalendarSubscriptionVisibilityScope,
    requestedTargets: CalendarSubscriptionTargets,
  ): Promise<CalendarSubscriptionTargets> {
    return match(visibilityScope)
      .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE, () => ({
        groupIds: [],
        userIds: [],
      }))
      .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS, async () => ({
        groupIds: await this.resolveExistingTargetIds(requestedTargets.groupIds, (groupIds) =>
          this.calendarSubscriptionRepository.listExistingGroupIds(groupIds),
        ),
        userIds: [],
      }))
      .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS, async () => ({
        groupIds: [],
        userIds: await this.resolveExistingTargetIds(requestedTargets.userIds, (userIds) =>
          this.calendarSubscriptionRepository.listExistingUserIds(userIds),
        ),
      }))
      .exhaustive();
  }

  private async resolveExistingTargetIds(
    requestedIds: UUIDType[],
    listExistingIds: (ids: UUIDType[]) => Promise<UUIDType[]>,
  ) {
    const uniqueRequestedIds = [...new Set(requestedIds)];

    if (!uniqueRequestedIds.length) {
      throw new BadRequestException("calendarSubscription.errors.targetsRequired");
    }

    const existingIds = await listExistingIds(uniqueRequestedIds);
    if (existingIds.length !== uniqueRequestedIds.length) {
      throw new BadRequestException("calendarSubscription.errors.targetNotFound");
    }

    return uniqueRequestedIds;
  }

  private enqueueSync(
    subscriptionId: UUIDType,
    currentUser: CurrentUserType,
    reason: CalendarSubscriptionSyncReason,
  ) {
    return this.calendarSubscriptionSyncQueueService.enqueueSubscriptionSync({
      tenantId: currentUser.tenantId,
      subscriptionId,
      reason,
    });
  }
}
