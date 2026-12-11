import {
  LIVE_TRAINING_DELIVERY_TYPES,
  LIVE_TRAINING_STATUSES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { match } from "ts-pattern";

import { EnvService } from "src/env/services/env.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createLiveTrainingFactory } from "../../../test/factory/live-training.factory";
import { createSecretFactory } from "../../../test/factory/secret.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import {
  buildLiveTrainingBody,
  createLiveTrainingHelpers,
  getFutureScheduleStep,
} from "../../../test/helpers/live-training";
import { storeLiveKitSettings } from "../../../test/helpers/livekit";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  CATALOG_FILTERS,
  CATALOG_FILTER_CASES,
  CATALOG_TRAININGS,
  CATALOG_VIEWERS,
  COURSE_LINKS,
  DATE_RANGE_FILTER_DAYS,
  FEATURE_GATED_ENDPOINTS,
  FEATURE_GATED_ENDPOINT_CASES,
  INVALID_DATE_RANGES,
  INVALID_DATE_RANGE_CASES,
  LATER_TRAINING_STARTS_IN_DAYS,
  VISIBILITY,
  VISIBILITY_CASES,
} from "./live-training-catalog.scenarios";

import type {
  CatalogFilter,
  CatalogTraining,
  CatalogViewer,
  FeatureGatedEndpoint,
  InvalidDateRange,
} from "./live-training-catalog.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

const MINUTES_IN_DAY = 24 * 60;

describe("Live training catalog (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runAsTenant: <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let enrollment: ReturnType<typeof createCourseEnrollmentHelpers>;
  let helpers: ReturnType<typeof createLiveTrainingHelpers>;
  let secretFactory: ReturnType<typeof createSecretFactory>;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runAsTenant = e2e.runAsTenant;
    runInTenant = (fn) => runAsTenant(e2e.defaultTenantId, fn);
    enrollment = createCourseEnrollmentHelpers({ app, db, runInTenant });
    helpers = createLiveTrainingHelpers({ app, db, runInTenant });
    secretFactory = createSecretFactory(app.get(EnvService));
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    await helpers.enableLiveTraining();
    await runInTenant(() => storeLiveKitSettings(secretFactory));
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterAll(async () => {
    await app.close();
  });

  const daysFromNow = (days: number) => getFutureScheduleStep(days * MINUTES_IN_DAY);

  const listedIds = (response: { body: { data: Array<{ id: UUIDType }> } }) =>
    response.body.data.map(({ id }) => id);

  /** Schedules a soon offline training, an already ended one and a later online one for a course. */
  const arrangeCatalog = async () => {
    const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const course = await helpers.arrangeCourse(admin.user.id);
    const soonOfflineId = await helpers.arrangeLiveTraining(admin, {
      startsAt: getFutureScheduleStep(60),
      endsAt: getFutureScheduleStep(120),
    });
    const endedOfflineId = await helpers.arrangeLiveTraining(admin, {
      startsAt: getFutureScheduleStep(180),
      endsAt: getFutureScheduleStep(240),
    });
    const endedSessionId = await helpers.arrangeStartedSession(admin, endedOfflineId);
    await helpers.endSession(admin, endedOfflineId, endedSessionId).expect(201);
    const laterOnlineId = await helpers.arrangeLiveTraining(admin, {
      deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE,
      startsAt: daysFromNow(LATER_TRAINING_STARTS_IN_DAYS),
      endsAt: getFutureScheduleStep(LATER_TRAINING_STARTS_IN_DAYS * MINUTES_IN_DAY + 60),
      linkedCourseIds: [course.id],
    });
    const trainingIds: Record<CatalogTraining, UUIDType> = {
      [CATALOG_TRAININGS.SOON_OFFLINE]: soonOfflineId,
      [CATALOG_TRAININGS.ENDED_OFFLINE]: endedOfflineId,
      [CATALOG_TRAININGS.LATER_ONLINE_FOR_COURSE]: laterOnlineId,
    };

    return { admin, courseId: course.id, trainingIds };
  };

  const filterQuery = (filter: CatalogFilter, courseId: UUIDType) =>
    match(filter)
      .with(CATALOG_FILTERS.NONE, () => ({}))
      .with(CATALOG_FILTERS.STATUS, () => ({ status: LIVE_TRAINING_STATUSES.ENDED }))
      .with(CATALOG_FILTERS.DELIVERY_TYPE, () => ({
        deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE,
      }))
      .with(CATALOG_FILTERS.DATE_RANGE, () => ({
        start: daysFromNow(DATE_RANGE_FILTER_DAYS.start),
        end: daysFromNow(DATE_RANGE_FILTER_DAYS.end),
      }))
      .with(CATALOG_FILTERS.LINKED_COURSE, () => ({ courseId }))
      .exhaustive();

  describe("listing", () => {
    it.each(CATALOG_FILTER_CASES)("$title", async ({ filter, expected }) => {
      const { admin, courseId, trainingIds } = await arrangeCatalog();

      const response = await helpers
        .listLiveTrainings(admin, filterQuery(filter, courseId))
        .expect(200);

      expect(listedIds(response)).toEqual(expected.map((training) => trainingIds[training]));
    });

    it("pages through the trainings the viewer may see", async () => {
      const { admin, trainingIds } = await arrangeCatalog();

      const response = await helpers.listLiveTrainings(admin, { page: 2, perPage: 2 }).expect(200);

      expect({ ids: listedIds(response), pagination: response.body.pagination }).toEqual({
        ids: [trainingIds[CATALOG_TRAININGS.LATER_ONLINE_FOR_COURSE]],
        pagination: { totalItems: 3, page: 2, perPage: 2 },
      });
    });

    it.each(INVALID_DATE_RANGE_CASES)(
      "rejects a date filter with $title",
      async ({ range, message }) => {
        const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

        const response = await helpers
          .listLiveTrainings(admin, invalidRangeQuery(range))
          .expect(400);

        expect(response.body.message).toBe(message);
      },
    );

    it("drops a cancelled training from the catalog", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const liveTrainingId = await helpers.arrangeLiveTraining(admin);

      await helpers.deleteLiveTraining(admin, liveTrainingId).expect(204);

      expect(listedIds(await helpers.listLiveTrainings(admin).expect(200))).toEqual([]);
      await helpers.getLiveTraining(admin, liveTrainingId).expect(404);
    });
  });

  const invalidRangeQuery = (range: InvalidDateRange) =>
    match(range)
      .with(INVALID_DATE_RANGES.ONLY_START, () => ({ start: daysFromNow(1) }))
      .with(INVALID_DATE_RANGES.END_BEFORE_START, () => ({
        start: daysFromNow(2),
        end: daysFromNow(1),
      }))
      .exhaustive();

  describe("visibility", () => {
    const arrangeViewers = async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const hostTrainer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
      const enrolledLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const unenrolledLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const course = await helpers.arrangeCourse(admin.user.id);
      await helpers.arrangeEnrollment(enrolledLearner.user.id, course.id);

      return { admin, hostTrainer, enrolledLearner, unenrolledLearner, courseId: course.id };
    };

    type Viewers = Awaited<ReturnType<typeof arrangeViewers>>;

    const viewerOf = (viewers: Viewers, viewer: CatalogViewer): SignedInUser =>
      match(viewer)
        .with(CATALOG_VIEWERS.ADMIN, () => viewers.admin)
        .with(CATALOG_VIEWERS.HOST_TRAINER, () => viewers.hostTrainer)
        .with(CATALOG_VIEWERS.ENROLLED_LEARNER, () => viewers.enrolledLearner)
        .with(CATALOG_VIEWERS.UNENROLLED_LEARNER, () => viewers.unenrolledLearner)
        .exhaustive();

    it.each(VISIBILITY_CASES)(
      "the $viewer $visibility a training $courseLink",
      async ({ viewer, courseLink, visibility }) => {
        const viewers = await arrangeViewers();
        const liveTrainingId = await helpers.arrangeLiveTraining(viewers.admin, {
          hostUserIds: [viewers.hostTrainer.user.id],
          linkedCourseIds: match(courseLink)
            .with(COURSE_LINKS.LINKED, () => [viewers.courseId])
            .with(COURSE_LINKS.UNLINKED, () => [])
            .exhaustive(),
        });
        const viewingUser = viewerOf(viewers, viewer);

        const detailsResponse = await helpers.getLiveTraining(viewingUser, liveTrainingId);
        const listResponse = await helpers.listLiveTrainings(viewingUser).expect(200);

        expect({ status: detailsResponse.status, listed: listedIds(listResponse) }).toEqual(
          match(visibility)
            .with(VISIBILITY.VISIBLE, () => ({ status: 200, listed: [liveTrainingId] }))
            .with(VISIBILITY.HIDDEN, () => ({ status: 404, listed: [] }))
            .exhaustive(),
        );
      },
    );

    it("never reveals trainings scheduled in another tenant", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const otherTenant = await createTenantFactory(dbAdmin).create();
      const foreignTraining = await runAsTenant(otherTenant.id, async () => {
        const organizer = await createUserFactory(db).create({ tenantId: otherTenant.id });

        return createLiveTrainingFactory(db).create({ authorId: organizer.id });
      });

      await helpers.getLiveTraining(admin, foreignTraining.id).expect(404);
      expect(listedIds(await helpers.listLiveTrainings(admin).expect(200))).toEqual([]);
    });
  });

  describe("feature switch", () => {
    it.each(FEATURE_GATED_ENDPOINT_CASES)(
      "refuses $title while live training is turned off",
      async ({ endpoint }) => {
        const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
        const liveTrainingId = await helpers.arrangeLiveTraining(admin);
        await helpers.enableLiveTraining({ liveTrainingEnabled: false });

        const response = await featureGatedRequest(endpoint, admin, liveTrainingId);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: 400,
          message: "common.toast.noAccess",
        });
      },
    );
  });

  const featureGatedRequest = (
    endpoint: FeatureGatedEndpoint,
    admin: SignedInUser,
    liveTrainingId: UUIDType,
  ) =>
    match(endpoint)
      .with(FEATURE_GATED_ENDPOINTS.LIST, () => helpers.listLiveTrainings(admin))
      .with(FEATURE_GATED_ENDPOINTS.DETAILS, () => helpers.getLiveTraining(admin, liveTrainingId))
      .with(FEATURE_GATED_ENDPOINTS.CREATE, () =>
        helpers.createLiveTraining(admin, buildLiveTrainingBody()),
      )
      .with(FEATURE_GATED_ENDPOINTS.SESSIONS, () => helpers.getSessions(admin, liveTrainingId))
      .exhaustive();
});
