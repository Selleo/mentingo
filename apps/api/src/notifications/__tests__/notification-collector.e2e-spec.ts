import { faker } from "@faker-js/faker";
import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_RECIPIENT_AUDIENCES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { outboxEvents } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { truncateTables } from "../../../test/helpers/test-helpers";
import { NotificationCollectorService } from "../services/notification-collector.service";

import {
  COLLECTOR_CAPTURE_TARGETS,
  COLLECTOR_REJECTION_KINDS,
  COLLECTOR_REJECTIONS,
  SOURCE_EVENT_ID,
} from "./notification-collector.scenarios";

import type {
  CollectorCaptureTarget,
  CollectorRejectionKind,
} from "./notification-collector.scenarios";
import type { NotificationCaptureOptions } from "../types/notification.types";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";

const NOTIFICATION_EVENT_TYPE = "NotificationEvent";

const NOTIFICATION_COLLECTOR_TABLES: Parameters<typeof truncateTables>[1] = ["outbox_events"];

describe("Notification collector (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: string;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let notificationCollectorService: NotificationCollectorService;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    tenantId = e2e.defaultTenantId;
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    notificationCollectorService = app.get(NotificationCollectorService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, NOTIFICATION_COLLECTOR_TABLES);
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, NOTIFICATION_COLLECTOR_TABLES);
  });

  const findPublishedNotifications = () =>
    runInTenant(async () => {
      const rows = await db
        .select({ payload: outboxEvents.payload })
        .from(outboxEvents)
        .where(eq(outboxEvents.eventType, NOTIFICATION_EVENT_TYPE));

      return rows.map(({ payload }) => payload.notificationData);
    });

  const courseAssignmentOptions = (): NotificationCaptureOptions => ({
    tenantId,
    audience: AUTOMATION_RECIPIENT_AUDIENCES.LEARNER,
    template: {
      event: AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_COURSE,
      language: SUPPORTED_LANGUAGES.EN,
      variables: { course_name: "Safety basics", formatted_course_due_date: "31.12.2026" },
    },
  });

  const overdueCoursesOptions = (): NotificationCaptureOptions => ({
    tenantId,
    template: {
      event: AUTOMATION_EVENT_KINDS.ADMIN_OVERDUE_COURSES,
      language: SUPPORTED_LANGUAGES.EN,
      variables: { course_name: "Safety basics" },
    },
  });

  const rejectedCaptureOptions = (kind: CollectorRejectionKind): NotificationCaptureOptions =>
    match(kind)
      .with(COLLECTOR_REJECTION_KINDS.OUTSIDE_COLLECTOR_CONTEXT, () => courseAssignmentOptions())
      .with(COLLECTOR_REJECTION_KINDS.MISSING_TEMPLATE, () => ({ tenantId }))
      .with(COLLECTOR_REJECTION_KINDS.FOREIGN_TENANT, () => ({
        ...courseAssignmentOptions(),
        tenantId: faker.string.uuid(),
      }))
      .exhaustive();

  const captureFor = (target: CollectorCaptureTarget, options: NotificationCaptureOptions) =>
    match(target)
      .with(COLLECTOR_CAPTURE_TARGETS.RECIPIENT, () =>
        notificationCollectorService.captureNotificationRecipient(
          { to: "learner@example.test" },
          options,
        ),
      )
      .with(COLLECTOR_CAPTURE_TARGETS.ITEM, async () =>
        notificationCollectorService.captureNotificationItem("item-1", options),
      )
      .exhaustive();

  it("publishes one notification per captured event kind", async () => {
    await runInTenant(() =>
      notificationCollectorService.publishCollectedNotifications(SOURCE_EVENT_ID, async () => {
        await notificationCollectorService.captureNotificationRecipient(
          { to: "first@example.test" },
          courseAssignmentOptions(),
        );
        await notificationCollectorService.captureNotificationRecipient(
          { to: "second@example.test" },
          courseAssignmentOptions(),
        );
        notificationCollectorService.captureNotificationItem(
          "overdue-course-1",
          overdueCoursesOptions(),
        );
      }),
    );

    const assignmentFields = {
      course_name: "Safety basics",
      formatted_course_due_date: "31.12.2026",
      has_deadline: true,
    };

    expect(await findPublishedNotifications()).toEqual(
      expect.arrayContaining([
        {
          occurrenceId: `${SOURCE_EVENT_ID}:${AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_COURSE}`,
          kind: AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_COURSE,
          recipients: [
            {
              itemId: "first@example.test:0",
              email: "first@example.test",
              language: SUPPORTED_LANGUAGES.EN,
              eventFields: assignmentFields,
              audience: AUTOMATION_RECIPIENT_AUDIENCES.LEARNER,
            },
            {
              itemId: "second@example.test:1",
              email: "second@example.test",
              language: SUPPORTED_LANGUAGES.EN,
              eventFields: assignmentFields,
              audience: AUTOMATION_RECIPIENT_AUDIENCES.LEARNER,
            },
          ],
          items: null,
        },
        {
          occurrenceId: `${SOURCE_EVENT_ID}:${AUTOMATION_EVENT_KINDS.ADMIN_OVERDUE_COURSES}`,
          kind: AUTOMATION_EVENT_KINDS.ADMIN_OVERDUE_COURSES,
          recipients: [],
          items: [{ itemId: "overdue-course-1", eventFields: { course_name: "Safety basics" } }],
        },
      ]),
    );
    expect(await findPublishedNotifications()).toHaveLength(2);
  });

  it("derives the same occurrence when a retried handler collects again", async () => {
    const collectAssignment = () =>
      runInTenant(() =>
        notificationCollectorService.publishCollectedNotifications(SOURCE_EVENT_ID, () =>
          notificationCollectorService.captureNotificationRecipient(
            { to: "learner@example.test" },
            courseAssignmentOptions(),
          ),
        ),
      );

    await collectAssignment();
    await collectAssignment();

    const assignmentOccurrence = expect.objectContaining({
      occurrenceId: `${SOURCE_EVENT_ID}:${AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_COURSE}`,
    });

    expect(await findPublishedNotifications()).toEqual([
      assignmentOccurrence,
      assignmentOccurrence,
    ]);
  });

  it("publishes nothing when preparation captures nothing", async () => {
    await runInTenant(() =>
      notificationCollectorService.publishCollectedNotifications(SOURCE_EVENT_ID, async () => {}),
    );

    expect(await findPublishedNotifications()).toEqual([]);
  });

  it.each(COLLECTOR_REJECTIONS)(
    "rejects the capture when $case",
    async ({ kind, target, expectedError }) => {
      const options = rejectedCaptureOptions(kind);

      const capture = match(kind)
        .with(COLLECTOR_REJECTION_KINDS.OUTSIDE_COLLECTOR_CONTEXT, () =>
          runInTenant(() => captureFor(target, options)),
        )
        .with(
          COLLECTOR_REJECTION_KINDS.MISSING_TEMPLATE,
          COLLECTOR_REJECTION_KINDS.FOREIGN_TENANT,
          () =>
            runInTenant(() =>
              notificationCollectorService.publishCollectedNotifications(SOURCE_EVENT_ID, () =>
                captureFor(target, options),
              ),
            ),
        )
        .exhaustive();

      await expect(capture).rejects.toThrow(expectedError);
      expect(await findPublishedNotifications()).toEqual([]);
    },
  );
});
