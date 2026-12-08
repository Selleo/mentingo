import { randomUUID } from "node:crypto";

import {
  ANNOUNCEMENT_EMAIL_TEMPLATES,
  ANNOUNCEMENT_SOURCE_TYPES,
  ANNOUNCEMENT_STATUSES,
  DEFAULT_LIVE_TRAINING_SETTINGS,
  LIVE_TRAINING_DELIVERY_TYPES,
  LIVE_TRAINING_MAX_PARTICIPANTS_LIMIT,
  LIVE_TRAINING_STATUSES,
  LIVE_TRAINING_VISIBILITY_SCOPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { EmailAdapter } from "src/common/emails/adapters/email.adapter";
import { EnvService } from "src/env/services/env.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { announcements, liveTrainings, users } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSecretFactory } from "../../../test/factory/secret.factory";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import {
  buildLiveTrainingBody,
  createLiveTrainingHelpers,
  getFutureScheduleStep,
} from "../../../test/helpers/live-training";
import { UNCONFIGURED_LIVEKIT, storeLiveKitSettings } from "../../../test/helpers/livekit";
import { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import { truncateAllTables } from "../../../test/helpers/test-helpers";
import { dispatchOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  CREATE_REJECTIONS,
  CREATE_REJECTION_CASES,
  DELETE_ACCESS_CASES,
  DELETE_BLOCKERS,
  DELETE_BLOCKER_CASES,
  EDIT_ACCESS_CASES,
  HOST_CANDIDATE_KEYWORD,
  MANAGERS,
  MATCHING_TRAINER_FIRST_NAME,
  REMINDER_OFFSET_MINUTES,
} from "./live-training-management.scenarios";

import type { CreateRejection, DeleteBlocker, Manager } from "./live-training-management.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

describe("Live training management (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let defaultTenantId: UUIDType;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let enrollment: ReturnType<typeof createCourseEnrollmentHelpers>;
  let helpers: ReturnType<typeof createLiveTrainingHelpers>;
  let secretFactory: ReturnType<typeof createSecretFactory>;
  let emailAdapter: EmailTestingAdapter;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    defaultTenantId = e2e.defaultTenantId;
    runInTenant = (fn) => e2e.runAsTenant(defaultTenantId, fn);
    enrollment = createCourseEnrollmentHelpers({ app, db, runInTenant });
    helpers = createLiveTrainingHelpers({ app, db, runInTenant });
    secretFactory = createSecretFactory(app.get(EnvService));

    const registeredEmailAdapter = app.get(EmailAdapter);
    if (!(registeredEmailAdapter instanceof EmailTestingAdapter)) {
      throw new Error("E2E tests must capture emails with EmailTestingAdapter");
    }
    emailAdapter = registeredEmailAdapter;
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    emailAdapter.clearEmails();
    await helpers.enableLiveTraining();
    await runInTenant(() => storeLiveKitSettings(secretFactory));
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterAll(async () => {
    await app.close();
  });

  const findLiveTrainingRows = () =>
    runInTenant(() =>
      db
        .select({
          id: liveTrainings.id,
          status: liveTrainings.status,
          deletedAt: liveTrainings.deletedAt,
        })
        .from(liveTrainings),
    );

  const minutesBefore = (timestamp: string, minutes: number) =>
    new Date(new Date(timestamp).getTime() - minutes * 60 * 1000).toISOString();

  /** A training organized by a trainer who invited another trainer to host it. */
  const arrangeManagedTraining = async () => {
    const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const organizingTrainer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
    const assignedHost = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
    const unrelatedTrainer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
    const liveTrainingId = await helpers.arrangeLiveTraining(organizingTrainer, {
      hostUserIds: [assignedHost.user.id],
    });

    return { admin, organizingTrainer, assignedHost, unrelatedTrainer, liveTrainingId };
  };

  type ManagedTraining = Awaited<ReturnType<typeof arrangeManagedTraining>>;

  const managerOf = (training: ManagedTraining, manager: Manager): SignedInUser =>
    match(manager)
      .with(MANAGERS.ADMIN, () => training.admin)
      .with(MANAGERS.ORGANIZING_TRAINER, () => training.organizingTrainer)
      .with(MANAGERS.ASSIGNED_HOST, () => training.assignedHost)
      .with(MANAGERS.UNRELATED_TRAINER, () => training.unrelatedTrainer)
      .exhaustive();

  describe("scheduling", () => {
    it("lets a trainer schedule a training they host, open to everyone without linked courses", async () => {
      const trainer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
      const body = buildLiveTrainingBody();

      await helpers.createLiveTraining(trainer, body).expect(201);

      const liveTrainingId = await helpers.findLatestLiveTrainingId(trainer.user.id);
      const response = await helpers.getLiveTraining(trainer, liveTrainingId).expect(200);
      expect(response.body.data).toMatchObject({
        title: body.title,
        authorId: trainer.user.id,
        hostIds: [trainer.user.id],
        linkedCourseIds: [],
        visibilityScope: LIVE_TRAINING_VISIBILITY_SCOPES.ALL,
        status: LIVE_TRAINING_STATUSES.SCHEDULED,
        maxParticipants: LIVE_TRAINING_MAX_PARTICIPANTS_LIMIT,
        settings: DEFAULT_LIVE_TRAINING_SETTINGS,
        currentSession: null,
        materials: { before: [], after: [] },
      });
    });

    it.each(CREATE_REJECTION_CASES)(
      "refuses to schedule a training when $title",
      async ({ rejection, status, message }) => {
        const { creator, body } = await arrangeCreateRejection(rejection);

        const response = await helpers.createLiveTraining(creator, body);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status,
          message,
        });
        expect(await findLiveTrainingRows()).toEqual([]);
      },
    );
  });

  const arrangeCreateRejection = async (rejection: CreateRejection) => {
    const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

    return match(rejection)
      .with(CREATE_REJECTIONS.END_NOT_AFTER_START, () => {
        const startsAt = getFutureScheduleStep(60);

        return { creator: admin, body: buildLiveTrainingBody({ startsAt, endsAt: startsAt }) };
      })
      .with(CREATE_REJECTIONS.UNKNOWN_HOST, () => ({
        creator: admin,
        body: buildLiveTrainingBody({ hostUserIds: [randomUUID()] }),
      }))
      .with(CREATE_REJECTIONS.HOST_WITHOUT_TRAINER_ROLE, async () => {
        const learner = await enrollment.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);

        return { creator: admin, body: buildLiveTrainingBody({ hostUserIds: [learner.id] }) };
      })
      .with(CREATE_REJECTIONS.UNKNOWN_COURSE, () => ({
        creator: admin,
        body: buildLiveTrainingBody({ linkedCourseIds: [randomUUID()] }),
      }))
      .with(CREATE_REJECTIONS.UNKNOWN_RESOURCE, () => ({
        creator: admin,
        body: buildLiveTrainingBody({ beforeResourceIds: [randomUUID()] }),
      }))
      .with(CREATE_REJECTIONS.ONLINE_WITHOUT_LIVEKIT, async () => {
        await runInTenant(() => storeLiveKitSettings(secretFactory, UNCONFIGURED_LIVEKIT));

        return {
          creator: admin,
          body: buildLiveTrainingBody({ deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE }),
        };
      })
      .with(CREATE_REJECTIONS.LEARNER_SCHEDULES, async () => ({
        creator: await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT),
        body: buildLiveTrainingBody(),
      }))
      .exhaustive();
  };

  describe("editing", () => {
    it.each(EDIT_ACCESS_CASES)(
      "answers $status when the $manager renames the training",
      async ({ manager, status }) => {
        const training = await arrangeManagedTraining();

        await helpers
          .updateLiveTraining(managerOf(training, manager), training.liveTrainingId, {
            title: "Renamed training",
          })
          .expect(status);
      },
    );

    it("keeps the organizer among the hosts when the hosts are reassigned", async () => {
      const training = await arrangeManagedTraining();

      const response = await helpers
        .updateLiveTraining(training.organizingTrainer, training.liveTrainingId, {
          hostUserIds: [training.unrelatedTrainer.user.id],
        })
        .expect(200);

      expect([...response.body.data.hostIds].sort()).toEqual(
        [training.organizingTrainer.user.id, training.unrelatedTrainer.user.id].sort(),
      );
    });

    it("opens the training to every learner once its last course link is removed", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const learner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const course = await helpers.arrangeCourse(admin.user.id);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin, {
        linkedCourseIds: [course.id],
      });
      await helpers.getLiveTraining(learner, liveTrainingId).expect(404);

      const response = await helpers
        .updateLiveTraining(admin, liveTrainingId, { linkedCourseIds: [] })
        .expect(200);

      expect(response.body.data).toMatchObject({
        linkedCourseIds: [],
        visibilityScope: LIVE_TRAINING_VISIBILITY_SCOPES.ALL,
      });
      await helpers.getLiveTraining(learner, liveTrainingId).expect(200);
    });

    it("changes one viewer permission without resetting the other", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin, {
        settings: { viewerPermissions: { microphoneEnabled: true } },
      });

      const response = await helpers
        .updateLiveTraining(admin, liveTrainingId, {
          settings: { viewerPermissions: { cameraEnabled: true } },
        })
        .expect(200);

      expect(response.body.data.settings).toEqual({
        viewerPermissions: { microphoneEnabled: true, cameraEnabled: true },
      });
    });

    it("keeps titles of other languages when a translation is added", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin, {
        title: "Live product training",
      });

      await helpers
        .updateLiveTraining(admin, liveTrainingId, {
          language: SUPPORTED_LANGUAGES.PL,
          title: "Szkolenie na żywo",
        })
        .expect(200);

      const english = await helpers.getLiveTraining(admin, liveTrainingId).expect(200);
      const polish = await helpers
        .sendAs(admin, request(app.getHttpServer()).get(`/api/live-training/${liveTrainingId}`))
        .query({ language: SUPPORTED_LANGUAGES.PL })
        .expect(200);
      expect({ english: english.body.data.title, polish: polish.body.data.title }).toEqual({
        english: "Live product training",
        polish: "Szkolenie na żywo",
      });
    });

    it("refuses an end time before the training's current start", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin, {
        startsAt: getFutureScheduleStep(60),
        endsAt: getFutureScheduleStep(120),
      });

      const response = await helpers
        .updateLiveTraining(admin, liveTrainingId, { endsAt: getFutureScheduleStep(30) })
        .expect(400);

      expect(response.body.message).toBe("liveTraining.errors.invalidSchedule");
    });
  });

  describe("cancelling", () => {
    it.each(DELETE_ACCESS_CASES)(
      "answers $status when the $manager cancels the training",
      async ({ manager, status, cancelled }) => {
        const training = await arrangeManagedTraining();

        await helpers
          .deleteLiveTraining(managerOf(training, manager), training.liveTrainingId)
          .expect(status);

        expect(await findLiveTrainingRows()).toEqual([
          match(cancelled)
            .with(true, () => ({
              id: training.liveTrainingId,
              status: LIVE_TRAINING_STATUSES.CANCELLED,
              deletedAt: expect.any(String),
            }))
            .with(false, () => ({
              id: training.liveTrainingId,
              status: LIVE_TRAINING_STATUSES.SCHEDULED,
              deletedAt: null,
            }))
            .exhaustive(),
        ]);
      },
    );

    it.each(DELETE_BLOCKER_CASES)(
      "refuses to cancel a training while $title",
      async ({ blocker, message }) => {
        const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
        const liveTrainingId = await arrangeDeleteBlocker(blocker, admin);

        const response = await helpers.deleteLiveTraining(admin, liveTrainingId).expect(400);

        expect(response.body.message).toBe(message);
        expect(await findLiveTrainingRows()).toEqual([
          expect.objectContaining({ id: liveTrainingId, deletedAt: null }),
        ]);
      },
    );
  });

  const arrangeDeleteBlocker = (blocker: DeleteBlocker, admin: SignedInUser) =>
    match(blocker)
      .with(DELETE_BLOCKERS.LIVE_LESSON, async () => {
        const { liveTrainingId } = await helpers.arrangeLiveLesson(admin);

        return liveTrainingId;
      })
      .with(DELETE_BLOCKERS.RUNNING_SESSION, async () => {
        const liveTrainingId = await helpers.arrangeLiveTraining(admin);
        await helpers.arrangeStartedSession(admin, liveTrainingId);

        return liveTrainingId;
      })
      .exhaustive();

  describe("host candidates", () => {
    const getHostCandidates = (actor: SignedInUser, liveTrainingId: UUIDType) =>
      helpers
        .sendAs(
          actor,
          request(app.getHttpServer()).get(`/api/live-training/${liveTrainingId}/host-candidates`),
        )
        .query({ keyword: HOST_CANDIDATE_KEYWORD });

    const renameUser = (userId: UUIDType, changes: { firstName: string; archived?: boolean }) =>
      runInTenant(() => db.update(users).set(changes).where(eq(users.id, userId)));

    it("suggests only active trainers matching the keyword", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const matchingTrainer = await enrollment.arrangeUser(SYSTEM_ROLE_SLUGS.TRAINER);
      const otherTrainer = await enrollment.arrangeUser(SYSTEM_ROLE_SLUGS.TRAINER);
      const archivedTrainer = await enrollment.arrangeUser(SYSTEM_ROLE_SLUGS.TRAINER);
      const matchingLearner = await enrollment.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      await renameUser(matchingTrainer.id, { firstName: MATCHING_TRAINER_FIRST_NAME });
      await renameUser(otherTrainer.id, { firstName: "Bob" });
      await renameUser(archivedTrainer.id, {
        firstName: MATCHING_TRAINER_FIRST_NAME,
        archived: true,
      });
      await renameUser(matchingLearner.id, { firstName: MATCHING_TRAINER_FIRST_NAME });
      const liveTrainingId = await helpers.arrangeLiveTraining(admin);

      const response = await getHostCandidates(admin, liveTrainingId).expect(200);

      expect(response.body).toMatchObject({
        data: [
          {
            id: matchingTrainer.id,
            fullName: `${MATCHING_TRAINER_FIRST_NAME} ${matchingTrainer.lastName}`,
            email: matchingTrainer.email,
            profilePictureUrl: null,
          },
        ],
        pagination: { totalItems: 1, page: 1 },
      });
    });

    it("hides host candidates from trainers who neither organize nor may edit the training", async () => {
      const training = await arrangeManagedTraining();

      const response = await getHostCandidates(training.unrelatedTrainer, training.liveTrainingId);

      expect({ status: response.status, message: response.body.message }).toEqual({
        status: 404,
        message: "liveTraining.errors.notFound",
      });
    });
  });

  describe("starts-soon reminder", () => {
    const findActiveReminders = (liveTrainingId: UUIDType) =>
      runInTenant(() =>
        db
          .select({
            status: announcements.status,
            emailTemplate: announcements.emailTemplate,
            scheduledAt: announcements.scheduledAt,
          })
          .from(announcements)
          .where(
            and(
              eq(announcements.sourceType, ANNOUNCEMENT_SOURCE_TYPES.LIVE_TRAINING),
              eq(announcements.sourceId, liveTrainingId),
              eq(announcements.emailTemplate, ANNOUNCEMENT_EMAIL_TEMPLATES.LIVE_TRAINING_REMINDER),
              isNull(announcements.deletedAt),
            ),
          ),
      ).then((reminders) =>
        reminders.map((reminder) => ({
          ...reminder,
          scheduledAt: reminder.scheduledAt && new Date(reminder.scheduledAt).toISOString(),
        })),
      );

    it("schedules a reminder fifteen minutes before the training starts", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const startsAt = getFutureScheduleStep(60);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin, { startsAt });

      await dispatchOutbox(app);

      expect(await findActiveReminders(liveTrainingId)).toEqual([
        {
          status: ANNOUNCEMENT_STATUSES.SCHEDULED,
          emailTemplate: ANNOUNCEMENT_EMAIL_TEMPLATES.LIVE_TRAINING_REMINDER,
          scheduledAt: minutesBefore(startsAt, REMINDER_OFFSET_MINUTES),
        },
      ]);
    });

    it("moves the reminder when the training is rescheduled", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin);
      await dispatchOutbox(app);
      const rescheduledStart = getFutureScheduleStep(180);

      await helpers
        .updateLiveTraining(admin, liveTrainingId, {
          startsAt: rescheduledStart,
          endsAt: getFutureScheduleStep(240),
        })
        .expect(200);
      await dispatchOutbox(app);

      expect(await findActiveReminders(liveTrainingId)).toEqual([
        expect.objectContaining({
          status: ANNOUNCEMENT_STATUSES.SCHEDULED,
          scheduledAt: minutesBefore(rescheduledStart, REMINDER_OFFSET_MINUTES),
        }),
      ]);
    });

    it("withdraws the reminder when the training is cancelled", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin);
      await dispatchOutbox(app);

      await helpers.deleteLiveTraining(admin, liveTrainingId).expect(204);
      await dispatchOutbox(app);

      expect(await findActiveReminders(liveTrainingId)).toEqual([]);
    });

    it("emails the reminder right away to enrolled learners when the training starts within fifteen minutes", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const enrolledLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const { courseId, liveTrainingId } = await helpers.arrangeLiveLesson(admin, {
        startsAt: getFutureScheduleStep(5),
        endsAt: getFutureScheduleStep(65),
      });
      await helpers.arrangeEnrollment(enrolledLearner.user.id, courseId);

      await deliverPendingAutomationEmails(app, defaultTenantId);

      expect(await findActiveReminders(liveTrainingId)).toEqual([
        expect.objectContaining({ status: ANNOUNCEMENT_STATUSES.PUBLISHED }),
      ]);
      expect(emailAdapter.getAllEmails().map(({ to }) => to)).toEqual([enrolledLearner.user.email]);
    });
  });
});
