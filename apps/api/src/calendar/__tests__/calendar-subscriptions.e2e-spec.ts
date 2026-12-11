import {
  CALENDAR_EVENT_SOURCE_TYPES,
  CALENDAR_SUBSCRIPTION_STATUSES,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
  SYSTEM_ROLE_SLUGS,
  type CalendarSubscriptionVisibilityScope,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { calendarSubscriptions, users } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createGroupMembershipFactory } from "../../../test/factory/group-membership.factory";
import {
  createCalendarFeedClientDouble,
  provideCalendarFeedClientDouble,
  resetCalendarFeedClientDouble,
} from "../../../test/helpers/calendar-feed-client-double";
import {
  buildCalendarFeed,
  createCalendarSubscriptionHelpers,
} from "../../../test/helpers/calendar-subscriptions";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  AUDIENCE_CASES,
  COMPANY_EVENT_TITLES,
  COMPANY_FEED_EVENTS,
  DEFAULT_COLOR,
  FEED_HOST,
  FEED_TOO_LARGE_ERROR_CODE,
  FEED_URLS,
  INVALID_SUBSCRIPTION_CASES,
  OVERSIZED_FEED_EVENTS,
  PERSONAL_COLOR,
  PRIVATE_FEED_EVENT,
  PRIVATE_TITLE_PLACEHOLDER,
  SECRET_FEED_TOKEN,
  SYNC_FAILURE_CASES,
  TEAM_EVENT_TITLES,
  TEAM_FEED_EVENTS,
  VIEWERS,
} from "./calendar-subscriptions.scenarios";

import type { Viewer } from "./calendar-subscriptions.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

type CalendarEventResponse = {
  id: UUIDType;
  title: string;
  sourceType: string;
  payload: {
    subscribedCalendar?: {
      subscriptionId: UUIDType;
      color: string;
      titlePlaceholder: string | null;
    };
  };
};

const LONG_AGO = "2020-01-01T00:00:00.000Z";

describe("Shared calendar subscriptions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let enrollment: ReturnType<typeof createCourseEnrollmentHelpers>;
  let calendars: ReturnType<typeof createCalendarSubscriptionHelpers>;
  const calendarFeedClientDouble = createCalendarFeedClientDouble();

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [provideCalendarFeedClientDouble(calendarFeedClientDouble)],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    enrollment = createCourseEnrollmentHelpers({ app, db, runInTenant });
    calendars = createCalendarSubscriptionHelpers({ app, db, runInTenant });
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    resetCalendarFeedClientDouble(calendarFeedClientDouble);
    calendarFeedClientDouble.feedsByUrl.set(
      FEED_URLS.COMPANY,
      buildCalendarFeed([...COMPANY_FEED_EVENTS]),
    );
    calendarFeedClientDouble.feedsByUrl.set(
      FEED_URLS.TEAM,
      buildCalendarFeed([...TEAM_FEED_EVENTS]),
    );
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterAll(async () => {
    await app.close();
  });

  /** An administrator, a member of one group, a person picked by name and someone in neither audience. */
  const arrangePeople = async () => {
    const administrator = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const groupMember = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const targetedPerson = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const outsider = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const group = await enrollment.arrangeGroupWithMembers([groupMember.user.id]);

    return { administrator, groupMember, targetedPerson, outsider, group };
  };

  type People = Awaited<ReturnType<typeof arrangePeople>>;

  const viewerOf = (people: People, viewer: Viewer): SignedInUser =>
    match(viewer)
      .with(VIEWERS.GROUP_MEMBER, () => people.groupMember)
      .with(VIEWERS.TARGETED_PERSON, () => people.targetedPerson)
      .with(VIEWERS.OUTSIDER, () => people.outsider)
      .exhaustive();

  const subscriptionBody = (
    people: People,
    visibilityScope: CalendarSubscriptionVisibilityScope = CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE,
  ) => ({
    name: "Company calendar",
    feedUrl: FEED_URLS.COMPANY,
    defaultColor: DEFAULT_COLOR,
    isAlwaysVisible: false,
    visibilityScope,
    groupIds: [people.group.id],
    userIds: [people.targetedPerson.user.id],
  });

  /** Adds the company calendar through the API and waits for the queued sync to import its events. */
  const arrangeSyncedCalendar = async (people: People, body: object = subscriptionBody(people)) => {
    const response = await calendars.createSubscription(people.administrator, body).expect(201);
    const subscriptionId: UUIDType = response.body.data.id;
    await calendars.waitForSubscriptionSync(subscriptionId);

    return subscriptionId;
  };

  const subscribedEventsOf = async (viewer: SignedInUser): Promise<CalendarEventResponse[]> => {
    const response = await calendars.listUpcomingEvents(viewer).expect(200);

    return response.body.data.events.filter(
      (event: CalendarEventResponse) =>
        event.sourceType === CALENDAR_EVENT_SOURCE_TYPES.SUBSCRIBED_CALENDAR,
    );
  };

  const subscribedEventTitlesOf = async (viewer: SignedInUser) =>
    (await subscribedEventsOf(viewer)).map(({ title }) => title).sort();

  const allowImmediateManualSync = (subscriptionId: UUIDType) =>
    runInTenant(() =>
      db
        .update(calendarSubscriptions)
        .set({ lastSyncAttemptAt: LONG_AGO })
        .where(eq(calendarSubscriptions.id, subscriptionId)),
    );

  describe("audience", () => {
    it.each(AUDIENCE_CASES)(
      "shows a calendar shared with $audience to the $viewer only when they are in it ($seesCalendar)",
      async ({ visibilityScope, viewer, seesCalendar }) => {
        const people = await arrangePeople();
        const subscriptionId = await arrangeSyncedCalendar(
          people,
          subscriptionBody(people, visibilityScope),
        );
        const viewingPerson = viewerOf(people, viewer);

        const visibleCalendars = await calendars
          .listVisibleSubscriptions(viewingPerson)
          .expect(200);

        expect(visibleCalendars.body.data.map(({ id }: { id: UUIDType }) => id)).toEqual(
          seesCalendar ? [subscriptionId] : [],
        );
        expect(await subscribedEventTitlesOf(viewingPerson)).toEqual(
          seesCalendar ? [...COMPANY_EVENT_TITLES].sort() : [],
        );
      },
    );

    it("shows a group calendar to someone as soon as they join the group", async () => {
      const people = await arrangePeople();
      await arrangeSyncedCalendar(
        people,
        subscriptionBody(people, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS),
      );

      await runInTenant(() =>
        createGroupMembershipFactory(db).create({
          groupId: people.group.id,
          userId: people.outsider.user.id,
        }),
      );

      expect(await subscribedEventTitlesOf(people.outsider)).toEqual(
        [...COMPANY_EVENT_TITLES].sort(),
      );
    });

    it("marks private events so each person sees a title in their own language", async () => {
      const people = await arrangePeople();
      calendarFeedClientDouble.feedsByUrl.set(
        FEED_URLS.COMPANY,
        buildCalendarFeed([...COMPANY_FEED_EVENTS, PRIVATE_FEED_EVENT]),
      );
      await arrangeSyncedCalendar(people);

      const titlePlaceholders = (await subscribedEventsOf(people.outsider)).map(
        (event) => event.payload.subscribedCalendar?.titlePlaceholder,
      );

      expect(titlePlaceholders.sort()).toEqual([null, null, PRIVATE_TITLE_PLACEHOLDER].sort());
      expect(await subscribedEventTitlesOf(people.outsider)).not.toContain(
        PRIVATE_FEED_EVENT.title,
      );
    });

    it("hides event details from people outside the calendar's audience", async () => {
      const people = await arrangePeople();
      await arrangeSyncedCalendar(
        people,
        subscriptionBody(people, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS),
      );
      const [memberEvent] = await subscribedEventsOf(people.groupMember);

      await calendars.getEventDetails(people.groupMember, memberEvent.id).expect(200);
      await calendars.getEventDetails(people.outsider, memberEvent.id).expect(404);
    });
  });

  describe("personal settings", () => {
    it("hides a calendar's events only for the person who hides it", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);

      await calendars
        .updatePreferences(people.groupMember, subscriptionId, { isVisible: false })
        .expect(200);

      expect(await subscribedEventTitlesOf(people.groupMember)).toEqual([]);
      expect(await subscribedEventTitlesOf(people.outsider)).toEqual(
        [...COMPANY_EVENT_TITLES].sort(),
      );
      const memberCalendars = await calendars.listVisibleSubscriptions(people.groupMember);
      expect(memberCalendars.body.data).toEqual([
        expect.objectContaining({ id: subscriptionId, isVisible: false }),
      ]);
    });

    it("paints events in the person's own color until they reset it", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);
      const eventColorsOf = async (viewer: SignedInUser) =>
        (await subscribedEventsOf(viewer)).map((event) => event.payload.subscribedCalendar?.color);

      await calendars
        .updatePreferences(people.groupMember, subscriptionId, { color: PERSONAL_COLOR })
        .expect(200);

      expect(await eventColorsOf(people.groupMember)).toEqual([PERSONAL_COLOR, PERSONAL_COLOR]);
      expect(await eventColorsOf(people.outsider)).toEqual([DEFAULT_COLOR, DEFAULT_COLOR]);

      await calendars
        .updatePreferences(people.groupMember, subscriptionId, { color: null })
        .expect(200);

      expect(await eventColorsOf(people.groupMember)).toEqual([DEFAULT_COLOR, DEFAULT_COLOR]);
    });

    it("refuses to hide a calendar the administrator made always visible", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people, {
        ...subscriptionBody(people),
        isAlwaysVisible: true,
      });

      const response = await calendars
        .updatePreferences(people.groupMember, subscriptionId, { isVisible: false })
        .expect(400);

      expect(response.body.message).toBe("calendarSubscription.errors.alwaysVisible");
      expect(await subscribedEventTitlesOf(people.groupMember)).toEqual(
        [...COMPANY_EVENT_TITLES].sort(),
      );
    });

    it("refuses settings for a calendar outside the person's audience", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(
        people,
        subscriptionBody(people, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS),
      );

      const response = await calendars
        .updatePreferences(people.outsider, subscriptionId, { color: PERSONAL_COLOR })
        .expect(404);

      expect(response.body.message).toBe("calendarSubscription.errors.notFound");
    });
  });

  describe("management", () => {
    it("lets only administrators manage shared calendars", async () => {
      const people = await arrangePeople();

      await calendars.createSubscription(people.outsider, subscriptionBody(people)).expect(403);
      await calendars.listManagedSubscriptions(people.outsider).expect(403);
    });

    it.each(INVALID_SUBSCRIPTION_CASES)(
      "rejects a calendar when $problem",
      async ({ override, message }) => {
        const people = await arrangePeople();

        const response = await calendars
          .createSubscription(people.administrator, { ...subscriptionBody(people), ...override })
          .expect(400);

        if (message) expect(response.body.message).toBe(message);
        expect(calendarFeedClientDouble.downloadFeed).not.toHaveBeenCalled();
      },
    );

    it("never sends the calendar's secret address back to anyone", async () => {
      const people = await arrangePeople();
      await arrangeSyncedCalendar(people);

      const managedCalendars = await calendars
        .listManagedSubscriptions(people.administrator)
        .expect(200);
      const visibleCalendars = await calendars
        .listVisibleSubscriptions(people.groupMember)
        .expect(200);

      expect(managedCalendars.body.data).toEqual([
        expect.objectContaining({
          feedHost: FEED_HOST,
          status: CALENDAR_SUBSCRIPTION_STATUSES.SYNCED,
          errorCode: null,
        }),
      ]);
      expect(JSON.stringify(managedCalendars.body)).not.toContain(SECRET_FEED_TOKEN);
      expect(JSON.stringify(visibleCalendars.body)).not.toContain(SECRET_FEED_TOKEN);
    });

    it.each(SYNC_FAILURE_CASES)(
      "tells the administrator when a feed $problem",
      async ({ feedUrl, feedContent, errorCode }) => {
        const people = await arrangePeople();
        if (feedContent) calendarFeedClientDouble.feedsByUrl.set(feedUrl, feedContent);

        const subscriptionId = await arrangeSyncedCalendar(people, {
          ...subscriptionBody(people),
          feedUrl,
        });

        expect(await calendars.readSubscription(subscriptionId)).toMatchObject({
          status: CALENDAR_SUBSCRIPTION_STATUSES.ERROR,
          errorCode,
        });
        expect(await subscribedEventTitlesOf(people.outsider)).toEqual([]);
      },
    );

    it("replaces the events when the administrator points the calendar at another feed", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);

      await calendars
        .updateSubscription(people.administrator, subscriptionId, {
          ...subscriptionBody(people),
          feedUrl: FEED_URLS.TEAM,
        })
        .expect(200);
      await calendars.waitForSubscriptionSync(subscriptionId);

      expect(await subscribedEventTitlesOf(people.outsider)).toEqual([...TEAM_EVENT_TITLES]);
    });

    it("removes events that disappear from the feed on the next sync", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);
      const [keptEvent] = COMPANY_FEED_EVENTS;
      calendarFeedClientDouble.feedsByUrl.set(FEED_URLS.COMPANY, buildCalendarFeed([keptEvent]));
      await allowImmediateManualSync(subscriptionId);

      await calendars.requestManualSync(people.administrator, subscriptionId).expect(201);
      await calendars.waitForSubscriptionSync(subscriptionId);

      expect(await subscribedEventTitlesOf(people.outsider)).toEqual([keptEvent.title]);
    });

    it("refuses a manual sync right after the previous one", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);

      const response = await calendars
        .requestManualSync(people.administrator, subscriptionId)
        .expect(409);

      expect(response.body.message).toBe("calendarSubscription.errors.syncCooldown");
    });

    it("removes a deleted calendar and its events for everyone", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);

      await calendars.deleteSubscription(people.administrator, subscriptionId).expect(200);

      expect(await subscribedEventTitlesOf(people.outsider)).toEqual([]);
      const visibleCalendars = await calendars.listVisibleSubscriptions(people.outsider);
      expect(visibleCalendars.body.data).toEqual([]);
    });

    it("keeps the new feed's events when the address changes while a sync is running", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);
      await allowImmediateManualSync(subscriptionId);
      calendarFeedClientDouble.downloadFeed.mockImplementationOnce(async () => {
        await calendars
          .updateSubscription(people.administrator, subscriptionId, {
            ...subscriptionBody(people),
            feedUrl: FEED_URLS.TEAM,
          })
          .expect(200);

        return buildCalendarFeed([...COMPANY_FEED_EVENTS]);
      });

      await calendars.requestManualSync(people.administrator, subscriptionId).expect(201);
      const syncedSubscription = await calendars.waitForSubscriptionSync(subscriptionId);

      expect(syncedSubscription.status).toBe(CALENDAR_SUBSCRIPTION_STATUSES.SYNCED);
      expect(await subscribedEventTitlesOf(people.outsider)).toEqual([...TEAM_EVENT_TITLES]);
    });

    it("leaves no events behind when a calendar is deleted while a sync is running", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);
      await allowImmediateManualSync(subscriptionId);
      calendarFeedClientDouble.downloadFeed.mockImplementationOnce(async () => {
        await calendars.deleteSubscription(people.administrator, subscriptionId).expect(200);

        return buildCalendarFeed([...COMPANY_FEED_EVENTS, ...TEAM_FEED_EVENTS]);
      });

      await calendars.requestManualSync(people.administrator, subscriptionId).expect(201);
      await calendars.waitForSyncQueueToDrain();

      expect(await calendars.countStoredEventsOf(subscriptionId)).toBe(0);
      expect(await subscribedEventTitlesOf(people.outsider)).toEqual([]);
    });

    it("keeps the last synced events when the feed grows too large to sync", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people);
      calendarFeedClientDouble.feedsByUrl.set(
        FEED_URLS.COMPANY,
        buildCalendarFeed([...OVERSIZED_FEED_EVENTS]),
      );
      await allowImmediateManualSync(subscriptionId);

      await calendars.requestManualSync(people.administrator, subscriptionId).expect(201);
      await calendars.waitForSubscriptionSync(subscriptionId);

      expect(await calendars.readSubscription(subscriptionId)).toMatchObject({
        status: CALENDAR_SUBSCRIPTION_STATUSES.ERROR,
        errorCode: FEED_TOO_LARGE_ERROR_CODE,
      });
      expect(await subscribedEventTitlesOf(people.outsider)).toEqual(
        [...COMPANY_EVENT_TITLES].sort(),
      );
    });

    it("lets the administrator keep editing a calendar after one of its people is deleted", async () => {
      const people = await arrangePeople();
      const subscriptionId = await arrangeSyncedCalendar(people, {
        ...subscriptionBody(people, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS),
        userIds: [people.targetedPerson.user.id, people.groupMember.user.id],
      });
      await runInTenant(() =>
        db
          .update(users)
          .set({ deletedAt: new Date().toISOString() })
          .where(eq(users.id, people.targetedPerson.user.id)),
      );

      const managedCalendars = await calendars
        .listManagedSubscriptions(people.administrator)
        .expect(200);
      const [managedCalendar] = managedCalendars.body.data;

      expect(managedCalendar.users.map(({ id }: { id: UUIDType }) => id)).toEqual([
        people.groupMember.user.id,
      ]);
      await calendars
        .updateSubscription(people.administrator, subscriptionId, {
          ...subscriptionBody(people, CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS),
          defaultColor: PERSONAL_COLOR,
          userIds: managedCalendar.users.map(({ id }: { id: UUIDType }) => id),
        })
        .expect(200);
    });
  });
});
