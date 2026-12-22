import { CALENDAR_SUBSCRIPTION_STATUSES, SUPPORTED_LANGUAGES } from "@repo/shared";
import { eq, like } from "drizzle-orm";
import request from "supertest";

import { SUBSCRIBED_CALENDAR_EVENT_UID_PREFIX } from "src/calendar/calendar.constants";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { calendarEvents, calendarSubscriptions } from "src/storage/schema";

import type { SignedInUser } from "./course-enrollment";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

type RunInTenant = <T>(fn: () => Promise<T>) => Promise<T>;

export type FeedEventFixture = {
  uid: string;
  title: string;
  startsInDays: number;
  recurrenceRule?: string;
  isPrivate?: boolean;
};

const DAY_MS = 86_400_000;
const EVENT_START_HOUR_UTC = 10;
const SYNC_WAIT_TIMEOUT_MS = 15_000;
const SYNC_POLL_INTERVAL_MS = 100;

const toIcalUtcDateTime = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

const getFixtureStart = (startsInDays: number) => {
  const today = new Date();
  return new Date(
    Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate(),
      EVENT_START_HOUR_UTC,
    ) +
      startsInDays * DAY_MS,
  );
};

/** Builds a minimal iCalendar feed whose one-hour events start the given number of days from today. */
export const buildCalendarFeed = (events: FeedEventFixture[]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mentingo//Calendar subscription tests//EN",
    ...events.flatMap((event) => {
      const startsAt = getFixtureStart(event.startsInDays);
      const endsAt = new Date(startsAt.getTime() + 3_600_000);

      return [
        "BEGIN:VEVENT",
        `UID:${event.uid}`,
        `DTSTART:${toIcalUtcDateTime(startsAt)}`,
        `DTEND:${toIcalUtcDateTime(endsAt)}`,
        ...(event.recurrenceRule ? [`RRULE:${event.recurrenceRule}`] : []),
        ...(event.isPrivate ? ["CLASS:PRIVATE"] : []),
        `SUMMARY:${event.title}`,
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
  ].join("\r\n");

export const createCalendarSubscriptionHelpers = ({
  app,
  db,
  runInTenant,
}: {
  app: INestApplication;
  db: DatabasePg;
  runInTenant: RunInTenant;
}) => {
  const sendAs = (actor: SignedInUser, pendingRequest: request.Test) =>
    pendingRequest.set("Cookie", actor.cookies);

  const createSubscription = (actor: SignedInUser, body: object) =>
    sendAs(actor, request(app.getHttpServer()).post("/api/calendar/subscriptions")).send(body);

  const updateSubscription = (actor: SignedInUser, subscriptionId: UUIDType, body: object) =>
    sendAs(
      actor,
      request(app.getHttpServer()).patch(`/api/calendar/subscriptions/${subscriptionId}`),
    ).send(body);

  const deleteSubscription = (actor: SignedInUser, subscriptionId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).delete(`/api/calendar/subscriptions/${subscriptionId}`),
    );

  const requestManualSync = (actor: SignedInUser, subscriptionId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).post(`/api/calendar/subscriptions/${subscriptionId}/sync`),
    );

  const listManagedSubscriptions = (actor: SignedInUser) =>
    sendAs(actor, request(app.getHttpServer()).get("/api/calendar/subscriptions")).query({
      language: SUPPORTED_LANGUAGES.EN,
    });

  const listVisibleSubscriptions = (actor: SignedInUser) =>
    sendAs(actor, request(app.getHttpServer()).get("/api/calendar/subscriptions/visible"));

  const updatePreferences = (actor: SignedInUser, subscriptionId: UUIDType, body: object) =>
    sendAs(
      actor,
      request(app.getHttpServer()).patch(
        `/api/calendar/subscriptions/${subscriptionId}/preferences`,
      ),
    ).send(body);

  const listUpcomingEvents = (actor: SignedInUser) =>
    sendAs(actor, request(app.getHttpServer()).get("/api/calendar/events")).query({
      start: new Date(Date.now() - DAY_MS).toISOString(),
      end: new Date(Date.now() + 60 * DAY_MS).toISOString(),
      language: SUPPORTED_LANGUAGES.EN,
    });

  const getEventDetails = (actor: SignedInUser, eventId: UUIDType) =>
    sendAs(actor, request(app.getHttpServer()).get(`/api/calendar/events/${eventId}`)).query({
      language: SUPPORTED_LANGUAGES.EN,
    });

  const readSubscription = (subscriptionId: UUIDType) =>
    runInTenant(async () => {
      const [subscription] = await db
        .select()
        .from(calendarSubscriptions)
        .where(eq(calendarSubscriptions.id, subscriptionId));

      return subscription;
    });

  /** Waits until the queued sync worker has finished with the subscription. */
  const waitForSubscriptionSync = async (subscriptionId: UUIDType) => {
    const deadline = Date.now() + SYNC_WAIT_TIMEOUT_MS;

    while (Date.now() < deadline) {
      const subscription = await readSubscription(subscriptionId);
      if (subscription && subscription.status !== CALENDAR_SUBSCRIPTION_STATUSES.SYNCING) {
        return subscription;
      }

      await new Promise((resolve) => setTimeout(resolve, SYNC_POLL_INTERVAL_MS));
    }

    throw new Error(`Calendar subscription ${subscriptionId} did not finish syncing`);
  };

  /** Waits until no sync job is waiting or running, for flows where the subscription row disappears. */
  const waitForSyncQueueToDrain = async () => {
    const syncQueue = app.get(QueueService).getQueue(QUEUE_NAMES.CALENDAR_SUBSCRIPTION_SYNC);
    const deadline = Date.now() + SYNC_WAIT_TIMEOUT_MS;

    while (Date.now() < deadline) {
      const jobCounts = await syncQueue.getJobCounts("waiting", "active", "delayed");
      if (Object.values(jobCounts).every((jobCount) => jobCount === 0)) return;

      await new Promise((resolve) => setTimeout(resolve, SYNC_POLL_INTERVAL_MS));
    }

    throw new Error("Calendar subscription sync queue did not drain");
  };

  const countStoredEventsOf = (subscriptionId: UUIDType) =>
    runInTenant(async () => {
      const storedEvents = await db
        .select({ id: calendarEvents.id })
        .from(calendarEvents)
        .where(
          like(calendarEvents.uid, `${SUBSCRIBED_CALENDAR_EVENT_UID_PREFIX}:${subscriptionId}:%`),
        );

      return storedEvents.length;
    });

  return {
    waitForSyncQueueToDrain,
    countStoredEventsOf,
    createSubscription,
    updateSubscription,
    deleteSubscription,
    requestManualSync,
    listManagedSubscriptions,
    listVisibleSubscriptions,
    updatePreferences,
    listUpcomingEvents,
    getEventDetails,
    readSubscription,
    waitForSubscriptionSync,
  };
};
