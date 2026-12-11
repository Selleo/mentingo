import { Inject, Injectable } from "@nestjs/common";
import {
  CALENDAR_EVENT_SOURCE_TYPES,
  CALENDAR_EVENT_STATUSES,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
  SUPPORTED_LANGUAGES,
  type CalendarEventSourceType,
  type SupportedLanguages,
} from "@repo/shared";
import {
  and,
  asc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lt,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { buildJsonbField } from "src/common/helpers/sqlHelpers";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import {
  calendarEvents,
  calendarSubscriptionEvents,
  calendarSubscriptionTargets,
  calendarSubscriptionUserPreferences,
  calendarSubscriptions,
  groupUsers,
  groups,
  users,
} from "src/storage/schema";

import { SUBSCRIBED_CALENDAR_EVENT_UID_PREFIX } from "../calendar.constants";

import type {
  CalendarEventTimeRange,
  CalendarSubscriptionInsert,
  CalendarSubscriptionPreferencesUpdate,
  CalendarSubscriptionSyncCompletion,
  CalendarSubscriptionTargets,
  CalendarSubscriptionUpdate,
  MappedSubscribedCalendarEvent,
  SubscribedCalendarEventPayload,
} from "../types/calendar-subscription.types";
import type { SubscribedCalendarEventRow } from "../types/calendar.types";

const EVENT_UPSERT_CHUNK_SIZE = 500;

@Injectable()
export class CalendarSubscriptionRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async listSubscriptions() {
    return this.db
      .select()
      .from(calendarSubscriptions)
      .orderBy(asc(calendarSubscriptions.createdAt));
  }

  async getSubscriptionById(subscriptionId: UUIDType) {
    const [subscription] = await this.db
      .select()
      .from(calendarSubscriptions)
      .where(eq(calendarSubscriptions.id, subscriptionId))
      .limit(1);

    return subscription ?? null;
  }

  async listTargetGroups(subscriptionIds: UUIDType[], language: SupportedLanguages) {
    if (!subscriptionIds.length) return [];

    return this.db
      .select({
        subscriptionId: calendarSubscriptionTargets.subscriptionId,
        id: groups.id,
        name: this.localizationService.getLocalizedSqlField(groups.name, language, groups),
      })
      .from(calendarSubscriptionTargets)
      .innerJoin(groups, eq(groups.id, calendarSubscriptionTargets.groupId))
      .where(inArray(calendarSubscriptionTargets.subscriptionId, subscriptionIds));
  }

  async listTargetUsers(subscriptionIds: UUIDType[]) {
    if (!subscriptionIds.length) return [];

    return this.db
      .select({
        subscriptionId: calendarSubscriptionTargets.subscriptionId,
        id: users.id,
        fullName: sql<
          string | null
        >`NULLIF(concat_ws(' ', ${users.firstName}, ${users.lastName}), '')`,
        email: users.email,
      })
      .from(calendarSubscriptionTargets)
      .innerJoin(users, eq(users.id, calendarSubscriptionTargets.userId))
      .where(
        and(
          inArray(calendarSubscriptionTargets.subscriptionId, subscriptionIds),
          isNull(users.deletedAt),
        ),
      );
  }

  async listExistingGroupIds(groupIds: UUIDType[]) {
    if (!groupIds.length) return [];

    const rows = await this.db
      .select({ id: groups.id })
      .from(groups)
      .where(inArray(groups.id, groupIds));

    return rows.map(({ id }) => id);
  }

  async listExistingUserIds(userIds: UUIDType[]) {
    if (!userIds.length) return [];

    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, userIds), isNull(users.deletedAt)));

    return rows.map(({ id }) => id);
  }

  async createSubscriptionWithTargets(
    subscription: CalendarSubscriptionInsert,
    targets: CalendarSubscriptionTargets,
  ) {
    return this.db.transaction(async (transaction) => {
      const [createdSubscription] = await transaction
        .insert(calendarSubscriptions)
        .values(subscription)
        .returning();

      const targetRows = this.buildTargetRows(createdSubscription.id, targets);
      if (targetRows.length) {
        await transaction.insert(calendarSubscriptionTargets).values(targetRows);
      }

      return createdSubscription;
    });
  }

  async updateSubscriptionWithTargets(
    subscriptionId: UUIDType,
    update: CalendarSubscriptionUpdate,
    targets: CalendarSubscriptionTargets,
  ) {
    return this.db.transaction(async (transaction) => {
      const [updatedSubscription] = await transaction
        .update(calendarSubscriptions)
        .set(update)
        .where(eq(calendarSubscriptions.id, subscriptionId))
        .returning();

      if (!updatedSubscription) return null;

      await transaction
        .delete(calendarSubscriptionTargets)
        .where(eq(calendarSubscriptionTargets.subscriptionId, subscriptionId));

      const targetRows = this.buildTargetRows(subscriptionId, targets);
      if (targetRows.length) {
        await transaction.insert(calendarSubscriptionTargets).values(targetRows);
      }

      return updatedSubscription;
    });
  }

  async updateSubscription(subscriptionId: UUIDType, update: CalendarSubscriptionUpdate) {
    const [subscription] = await this.db
      .update(calendarSubscriptions)
      .set(update)
      .where(eq(calendarSubscriptions.id, subscriptionId))
      .returning();

    return subscription ?? null;
  }

  async deleteSubscriptionWithEvents(subscriptionId: UUIDType) {
    await this.db.transaction(async (transaction) => {
      await transaction
        .select({ id: calendarSubscriptions.id })
        .from(calendarSubscriptions)
        .where(eq(calendarSubscriptions.id, subscriptionId))
        .for("update");

      const subscriptionEventIds = transaction
        .select({ calendarEventId: calendarSubscriptionEvents.calendarEventId })
        .from(calendarSubscriptionEvents)
        .where(eq(calendarSubscriptionEvents.subscriptionId, subscriptionId));

      await transaction
        .delete(calendarEvents)
        .where(inArray(calendarEvents.id, subscriptionEventIds));

      await transaction
        .delete(calendarSubscriptions)
        .where(eq(calendarSubscriptions.id, subscriptionId));
    });
  }

  async listAccessibleSubscriptions(userId: UUIDType) {
    return this.db
      .select({
        id: calendarSubscriptions.id,
        name: calendarSubscriptions.name,
        color: sql<string>`COALESCE(${calendarSubscriptionUserPreferences.color}, ${calendarSubscriptions.defaultColor})`,
        defaultColor: calendarSubscriptions.defaultColor,
        isVisible: sql<boolean>`${calendarSubscriptions.isAlwaysVisible} OR COALESCE(${calendarSubscriptionUserPreferences.isVisible}, true)`,
        isAlwaysVisible: calendarSubscriptions.isAlwaysVisible,
      })
      .from(calendarSubscriptions)
      .leftJoin(calendarSubscriptionUserPreferences, this.getUserPreferencesJoinCondition(userId))
      .where(this.getSubscriptionAccessCondition(userId))
      .orderBy(asc(calendarSubscriptions.name));
  }

  async getAccessibleSubscription(subscriptionId: UUIDType, userId: UUIDType) {
    const [subscription] = await this.db
      .select()
      .from(calendarSubscriptions)
      .where(
        and(
          eq(calendarSubscriptions.id, subscriptionId),
          this.getSubscriptionAccessCondition(userId),
        ),
      )
      .limit(1);

    return subscription ?? null;
  }

  async upsertUserPreferences(
    subscriptionId: UUIDType,
    userId: UUIDType,
    preferences: CalendarSubscriptionPreferencesUpdate,
  ) {
    await this.db
      .insert(calendarSubscriptionUserPreferences)
      .values({ subscriptionId, userId, ...preferences })
      .onConflictDoUpdate({
        target: [
          calendarSubscriptionUserPreferences.tenantId,
          calendarSubscriptionUserPreferences.subscriptionId,
          calendarSubscriptionUserPreferences.userId,
        ],
        set: { ...preferences, updatedAt: new Date().toISOString() },
      });
  }

  async listVisibleSubscribedCalendarEventsInRange(
    userId: UUIDType,
    range: CalendarEventTimeRange,
    language: SupportedLanguages,
  ) {
    return this.selectSubscribedCalendarEventRows(
      userId,
      language,
      and(
        lt(calendarEvents.startsAt, range.end),
        gt(calendarEvents.endsAt, range.start),
        or(
          eq(calendarSubscriptions.isAlwaysVisible, true),
          isNull(calendarSubscriptionUserPreferences.isVisible),
          eq(calendarSubscriptionUserPreferences.isVisible, true),
        ),
      ),
    );
  }

  async getAccessibleSubscribedCalendarEvent(
    userId: UUIDType,
    eventId: UUIDType,
    language: SupportedLanguages,
  ) {
    const [event] = await this.selectSubscribedCalendarEventRows(
      userId,
      language,
      eq(calendarEvents.id, eventId),
    );

    return event ?? null;
  }

  /**
   * Records a finished sync under the subscription's row lock, so syncs and deletion of one calendar never
   * interleave. Saves nothing and returns false when the calendar was deleted or re-pointed meanwhile.
   */
  async completeSubscriptionSync(completion: CalendarSubscriptionSyncCompletion) {
    return this.db.transaction(async (transaction) => {
      const [lockedSubscription] = await transaction
        .select({ encryptedFeedUrl: calendarSubscriptions.encryptedFeedUrl })
        .from(calendarSubscriptions)
        .where(eq(calendarSubscriptions.id, completion.subscriptionId))
        .for("update");

      if (lockedSubscription?.encryptedFeedUrl.ciphertext !== completion.syncedFeedUrlCiphertext) {
        return false;
      }

      if (completion.feedEvents) {
        await this.writeSubscriptionEvents(
          transaction,
          completion.subscriptionId,
          completion.feedEvents,
        );
      }

      await transaction
        .update(calendarSubscriptions)
        .set(completion.subscriptionUpdate)
        .where(eq(calendarSubscriptions.id, completion.subscriptionId));

      return true;
    });
  }

  private async writeSubscriptionEvents(
    transaction: DatabasePg,
    subscriptionId: UUIDType,
    feedEvents: MappedSubscribedCalendarEvent[],
  ) {
    for (let offset = 0; offset < feedEvents.length; offset += EVENT_UPSERT_CHUNK_SIZE) {
      const feedEventsChunk = feedEvents.slice(offset, offset + EVENT_UPSERT_CHUNK_SIZE);
      const upsertedCalendarEvents = await transaction
        .insert(calendarEvents)
        .values(
          feedEventsChunk.map((feedEvent) => ({
            uid: this.buildSubscribedEventUid(subscriptionId, feedEvent.externalEventId),
            baseLanguage: SUPPORTED_LANGUAGES.EN,
            availableLocales: [SUPPORTED_LANGUAGES.EN],
            title: buildJsonbField(SUPPORTED_LANGUAGES.EN, feedEvent.title),
            description: feedEvent.description
              ? buildJsonbField(SUPPORTED_LANGUAGES.EN, feedEvent.description)
              : null,
            startsAt: feedEvent.startsAt,
            endsAt: feedEvent.endsAt,
            allDay: feedEvent.allDay,
            timezone: feedEvent.timezone,
            location: feedEvent.location,
            status: CALENDAR_EVENT_STATUSES.SCHEDULED,
          })),
        )
        .onConflictDoUpdate({
          target: [calendarEvents.tenantId, calendarEvents.uid],
          set: {
            title: sql.raw(`excluded.${calendarEvents.title.name}`),
            description: sql.raw(`excluded.${calendarEvents.description.name}`),
            startsAt: sql.raw(`excluded.${calendarEvents.startsAt.name}`),
            endsAt: sql.raw(`excluded.${calendarEvents.endsAt.name}`),
            allDay: sql.raw(`excluded.${calendarEvents.allDay.name}`),
            timezone: sql.raw(`excluded.${calendarEvents.timezone.name}`),
            location: sql.raw(`excluded.${calendarEvents.location.name}`),
            status: CALENDAR_EVENT_STATUSES.SCHEDULED,
            deletedAt: null,
            updatedAt: new Date().toISOString(),
          },
        })
        .returning({ id: calendarEvents.id, uid: calendarEvents.uid });

      const calendarEventIdsByUid = new Map(
        upsertedCalendarEvents.map((calendarEvent) => [calendarEvent.uid, calendarEvent.id]),
      );

      await transaction
        .insert(calendarSubscriptionEvents)
        .values(
          feedEventsChunk.flatMap((feedEvent) => {
            const calendarEventId = calendarEventIdsByUid.get(
              this.buildSubscribedEventUid(subscriptionId, feedEvent.externalEventId),
            );
            if (!calendarEventId) return [];

            return [
              {
                subscriptionId,
                calendarEventId,
                externalEventId: feedEvent.externalEventId,
                webLink: feedEvent.webLink,
                titlePlaceholder: feedEvent.titlePlaceholder,
              },
            ];
          }),
        )
        .onConflictDoUpdate({
          target: [
            calendarSubscriptionEvents.tenantId,
            calendarSubscriptionEvents.subscriptionId,
            calendarSubscriptionEvents.externalEventId,
          ],
          set: {
            calendarEventId: sql.raw(`excluded.${calendarSubscriptionEvents.calendarEventId.name}`),
            webLink: sql.raw(`excluded.${calendarSubscriptionEvents.webLink.name}`),
            titlePlaceholder: sql.raw(
              `excluded.${calendarSubscriptionEvents.titlePlaceholder.name}`,
            ),
            updatedAt: new Date().toISOString(),
          },
        });
    }

    const seenExternalEventIds = feedEvents.map(({ externalEventId }) => externalEventId);
    const staleCalendarEventIds = transaction
      .select({ calendarEventId: calendarSubscriptionEvents.calendarEventId })
      .from(calendarSubscriptionEvents)
      .where(
        and(
          eq(calendarSubscriptionEvents.subscriptionId, subscriptionId),
          seenExternalEventIds.length
            ? notInArray(calendarSubscriptionEvents.externalEventId, seenExternalEventIds)
            : undefined,
        ),
      );

    await transaction
      .delete(calendarEvents)
      .where(inArray(calendarEvents.id, staleCalendarEventIds));
  }

  private async selectSubscribedCalendarEventRows(
    userId: UUIDType,
    language: SupportedLanguages,
    condition: SQL | undefined,
  ): Promise<SubscribedCalendarEventRow[]> {
    return this.db
      .select({
        id: calendarEvents.id,
        uid: calendarEvents.uid,
        sourceType: sql<CalendarEventSourceType>`${CALENDAR_EVENT_SOURCE_TYPES.SUBSCRIBED_CALENDAR}::text`,
        sourceId: calendarSubscriptionEvents.id,
        title: this.localizationService.getLocalizedSqlField(
          calendarEvents.title,
          language,
          calendarEvents,
        ),
        description: this.localizationService.getLocalizedSqlField(
          calendarEvents.description,
          language,
          calendarEvents,
        ),
        startsAt: sql<string>`${calendarEvents.startsAt}`,
        endsAt: sql<string>`${calendarEvents.endsAt}`,
        allDay: calendarEvents.allDay,
        timezone: calendarEvents.timezone,
        location: calendarEvents.location,
        status: calendarEvents.status,
        payload: sql<SubscribedCalendarEventPayload>`
          jsonb_build_object(
            'subscribedCalendar',
            jsonb_build_object(
              'subscriptionId', ${calendarSubscriptions.id},
              'calendarName', ${calendarSubscriptions.name},
              'color', COALESCE(${calendarSubscriptionUserPreferences.color}, ${calendarSubscriptions.defaultColor}),
              'webLink', ${calendarSubscriptionEvents.webLink},
              'titlePlaceholder', ${calendarSubscriptionEvents.titlePlaceholder}
            )
          )
        `,
        authorId: sql<UUIDType | null>`NULL`,
      })
      .from(calendarSubscriptionEvents)
      .innerJoin(calendarEvents, eq(calendarEvents.id, calendarSubscriptionEvents.calendarEventId))
      .innerJoin(
        calendarSubscriptions,
        eq(calendarSubscriptions.id, calendarSubscriptionEvents.subscriptionId),
      )
      .leftJoin(calendarSubscriptionUserPreferences, this.getUserPreferencesJoinCondition(userId))
      .where(
        and(
          isNull(calendarEvents.deletedAt),
          this.getSubscriptionAccessCondition(userId),
          condition,
        ),
      )
      .orderBy(calendarEvents.startsAt);
  }

  private buildSubscribedEventUid(subscriptionId: UUIDType, externalEventId: string) {
    return `${SUBSCRIBED_CALENDAR_EVENT_UID_PREFIX}:${subscriptionId}:${externalEventId}`;
  }

  private buildTargetRows(subscriptionId: UUIDType, targets: CalendarSubscriptionTargets) {
    return [
      ...targets.groupIds.map((groupId) => ({ subscriptionId, groupId })),
      ...targets.userIds.map((userId) => ({ subscriptionId, userId })),
    ];
  }

  private getUserPreferencesJoinCondition(userId: UUIDType) {
    return and(
      eq(calendarSubscriptionUserPreferences.subscriptionId, calendarSubscriptions.id),
      eq(calendarSubscriptionUserPreferences.userId, userId),
    );
  }

  private getSubscriptionAccessCondition(userId: UUIDType) {
    const isDirectlyTargeted = exists(
      this.db
        .select({ id: calendarSubscriptionTargets.id })
        .from(calendarSubscriptionTargets)
        .where(
          and(
            eq(calendarSubscriptionTargets.subscriptionId, calendarSubscriptions.id),
            eq(calendarSubscriptionTargets.userId, userId),
          ),
        ),
    );

    const isTargetedThroughGroup = exists(
      this.db
        .select({ id: calendarSubscriptionTargets.id })
        .from(calendarSubscriptionTargets)
        .innerJoin(groupUsers, eq(groupUsers.groupId, calendarSubscriptionTargets.groupId))
        .where(
          and(
            eq(calendarSubscriptionTargets.subscriptionId, calendarSubscriptions.id),
            eq(groupUsers.userId, userId),
          ),
        ),
    );

    return or(
      eq(calendarSubscriptions.visibilityScope, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE),
      and(
        eq(calendarSubscriptions.visibilityScope, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS),
        isDirectlyTargeted,
      ),
      and(
        eq(calendarSubscriptions.visibilityScope, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS),
        isTargetedThroughGroup,
      ),
    );
  }
}
