import { randomUUID } from "node:crypto";

import { ANNOUNCEMENT_SOURCE_TYPES } from "@repo/shared";
import { Value } from "@sinclair/typebox/value";
import { eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { EmailAdapter } from "src/common/emails/adapters/email.adapter";
import { QUEUE_NAMES, QueueService } from "src/queue";
import {
  announcements,
  contentMarketplaceCourseLineages,
  userAnnouncements,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createContentMarketplaceLineageFactory } from "../../../test/factory/content-marketplace-lineage.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import {
  buildMarketplaceListing,
  connectTenantToMarketplace,
  FAKE_MARKETPLACE_METHODS,
  startFakeContentMarketplace,
  type FakeContentMarketplace,
} from "../../../test/helpers/content-marketplace-plugin";
import { truncateAllTables } from "../../../test/helpers/test-helpers";
import { dispatchOutbox, waitForOutbox } from "../../../test/helpers/wait-for-outbox";
import { ContentMarketplaceUpdateCheckCron } from "../content-marketplace-update-check.cron";
import { contentMarketplaceUpdateCheckSchema } from "../schemas/content-marketplace.schema";
import { ContentMarketplaceCourseUpdateService } from "../services/content-marketplace-course-update.service";

import {
  ANNOUNCED_VERSIONS,
  COURSE_UPDATE_NOTICE,
  LISTING_STATES,
  UPDATE_CHECK_CASES,
  UPDATED_COURSE_TITLES,
} from "./content-marketplace-course-updates.scenarios";

import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

type UpdateCheckCase = (typeof UPDATE_CHECK_CASES)[number];

describe("Content marketplace course updates (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let marketplace: FakeContentMarketplace;
  let emailAdapter: EmailTestingAdapter;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    marketplace = await startFakeContentMarketplace();
    emailAdapter = app.get<EmailAdapter, EmailTestingAdapter>(EmailAdapter);
  });

  beforeEach(async () => {
    marketplace.reset();
    emailAdapter.clearEmails();
    await truncateAllTables(dbAdmin, db);
    await runInTenant(() => connectTenantToMarketplace(app, marketplace));
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    await marketplace.close();
    await app.close();
  });

  const arrangeAdmin = () =>
    runInTenant(() => createUserFactory(db).withAdminSettings(db).create({ tenantId }));

  const arrangeStudent = () =>
    runInTenant(() => createUserFactory(db).withUserSettings(db).create({ tenantId }));

  /** Seeds a course copied from a listing at `versionId`, as the copy's import records it. */
  const arrangeCopiedCourse = (options: {
    versionId: UUIDType;
    notifiedUpdateVersionId?: UUIDType | null;
    isArchived?: boolean;
    title?: string;
  }) =>
    runInTenant(async () => {
      const author = await createUserFactory(db).create({ tenantId });
      const course = await createCourseFactory(db).create({
        authorId: author.id,
        originalId: randomUUID(),
        isArchived: options.isArchived ?? false,
        ...(options.title && { title: options.title }),
      });
      const lineage = await createContentMarketplaceLineageFactory(db).create({
        courseId: course.id,
        versionId: options.versionId,
        notifiedUpdateVersionId: options.notifiedUpdateVersionId ?? null,
      });

      return { courseId: course.id, listingId: lineage.listingId };
    });

  const publishListingVersion = (listingId: UUIDType, versionId: UUIDType) =>
    marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, `/listings/${listingId}`, {
      status: 200,
      json: buildMarketplaceListing({ id: listingId, versionId }),
    });

  const arrangeCourseWithNewerVersion = async (title?: string) => {
    const copiedCourse = await arrangeCopiedCourse({ versionId: randomUUID(), title });
    publishListingVersion(copiedCourse.listingId, randomUUID());

    return copiedCourse;
  };

  const arrangeUpdateCheckCase = async ({ listing, announced, isArchived }: UpdateCheckCase) => {
    const copiedVersionId = randomUUID();
    const newerVersionId = randomUUID();
    const notifiedUpdateVersionId = match(announced)
      .with(ANNOUNCED_VERSIONS.NONE, () => null)
      .with(ANNOUNCED_VERSIONS.LISTING_VERSION, () => newerVersionId)
      .with(ANNOUNCED_VERSIONS.EARLIER_UPDATE, () => randomUUID())
      .exhaustive();
    const { listingId } = await arrangeCopiedCourse({
      versionId: copiedVersionId,
      notifiedUpdateVersionId,
      isArchived,
    });

    match(listing)
      .with(LISTING_STATES.SAME_VERSION, () => publishListingVersion(listingId, copiedVersionId))
      .with(LISTING_STATES.NEWER_VERSION, () => publishListingVersion(listingId, newerVersionId))
      .with(LISTING_STATES.REMOVED, () => undefined)
      .exhaustive();
  };

  const checkForCourseUpdates = async () => {
    await runInTenant(() =>
      app.get(ContentMarketplaceCourseUpdateService).announceAvailableCourseUpdates(tenantId),
    );
    await dispatchOutbox(app);
  };

  const findCourseUpdateAnnouncements = () =>
    runInTenant(() =>
      db
        .select({
          id: announcements.id,
          title: announcements.title,
          content: announcements.content,
          linkPath: announcements.linkPath,
        })
        .from(announcements)
        .where(
          eq(announcements.sourceType, ANNOUNCEMENT_SOURCE_TYPES.CONTENT_MARKETPLACE_COURSE_UPDATE),
        ),
    );

  const findAnnouncementRecipientIds = (announcementId: UUIDType) =>
    runInTenant(async () => {
      const recipients = await db
        .select({ userId: userAnnouncements.userId })
        .from(userAnnouncements)
        .where(eq(userAnnouncements.announcementId, announcementId));

      return recipients.map(({ userId }) => userId);
    });

  /** Update checks queued for the tenant since `since`, whatever state their job is in now. */
  const findQueuedUpdateChecks = async (since: number) => {
    const jobs = await app
      .get(QueueService)
      .getQueue(QUEUE_NAMES.CONTENT_MARKETPLACE_UPDATE_CHECKS)
      .getJobs(["waiting", "active", "delayed", "completed", "failed"]);

    return jobs.filter(
      (job) =>
        job.timestamp >= since &&
        Value.Check(contentMarketplaceUpdateCheckSchema, job.data) &&
        job.data.tenantId === tenantId,
    );
  };

  describe("checking for new versions", () => {
    it.each(UPDATE_CHECK_CASES)(
      "announces an update: $isAnnounced when $situation",
      async (updateCheckCase) => {
        await arrangeAdmin();
        await arrangeUpdateCheckCase(updateCheckCase);

        await checkForCourseUpdates();

        expect(await findCourseUpdateAnnouncements()).toHaveLength(
          updateCheckCase.isAnnounced ? 1 : 0,
        );
      },
    );

    it("announces a new version only once when the check runs again", async () => {
      await arrangeAdmin();
      await arrangeCourseWithNewerVersion();

      await checkForCourseUpdates();
      await checkForCourseUpdates();

      expect(await findCourseUpdateAnnouncements()).toHaveLength(1);
    });

    it("remembers the announced version on the copied course", async () => {
      await arrangeAdmin();
      const { courseId, listingId } = await arrangeCopiedCourse({ versionId: randomUUID() });
      const newerVersionId = randomUUID();
      publishListingVersion(listingId, newerVersionId);

      await checkForCourseUpdates();
      const [lineage] = await runInTenant(() =>
        db
          .select({
            notifiedUpdateVersionId: contentMarketplaceCourseLineages.notifiedUpdateVersionId,
          })
          .from(contentMarketplaceCourseLineages)
          .where(eq(contentMarketplaceCourseLineages.courseId, courseId)),
      );

      expect(lineage).toEqual({ notifiedUpdateVersionId: newerVersionId });
    });

    it("does not ask the plugin about listings while the marketplace is disabled", async () => {
      await arrangeAdmin();
      const { listingId } = await arrangeCourseWithNewerVersion();
      marketplace.disableMarketplace();

      await checkForCourseUpdates();

      expect(
        marketplace.findRequests(FAKE_MARKETPLACE_METHODS.GET, `/listings/${listingId}`),
      ).toEqual([]);
      expect(await findCourseUpdateAnnouncements()).toEqual([]);
    });
  });

  describe("notifying admins", () => {
    it("names the updated course in one in-app notice that links to the marketplace", async () => {
      await arrangeAdmin();
      const [courseTitle] = UPDATED_COURSE_TITLES;
      await arrangeCourseWithNewerVersion(courseTitle);

      await checkForCourseUpdates();
      const [announcement] = await findCourseUpdateAnnouncements();

      expect(announcement).toMatchObject({
        title: { en: COURSE_UPDATE_NOTICE.SINGLE_COURSE_TITLE },
        content: { en: expect.stringContaining(courseTitle) },
        linkPath: COURSE_UPDATE_NOTICE.LINK_PATH,
      });
    });

    it("groups several updated courses into a single notice", async () => {
      await arrangeAdmin();
      for (const courseTitle of UPDATED_COURSE_TITLES)
        await arrangeCourseWithNewerVersion(courseTitle);

      await checkForCourseUpdates();
      const notices = await findCourseUpdateAnnouncements();

      expect(notices).toEqual([
        expect.objectContaining({
          title: expect.objectContaining({ en: COURSE_UPDATE_NOTICE.SEVERAL_COURSES_TITLE }),
        }),
      ]);
      for (const courseTitle of UPDATED_COURSE_TITLES)
        expect(notices[0].content.en).toContain(courseTitle);
    });

    it("shows the notice to admins and not to learners", async () => {
      const admin = await arrangeAdmin();
      await arrangeStudent();
      await arrangeCourseWithNewerVersion();

      await checkForCourseUpdates();
      const [announcement] = await findCourseUpdateAnnouncements();

      expect(await findAnnouncementRecipientIds(announcement.id)).toEqual([admin.id]);
    });

    it("emails admins and not learners about the updated course", async () => {
      const admin = await arrangeAdmin();
      await arrangeStudent();
      const [courseTitle] = UPDATED_COURSE_TITLES;
      await arrangeCourseWithNewerVersion(courseTitle);

      await checkForCourseUpdates();
      await deliverPendingAutomationEmails(app, tenantId);
      const emails = emailAdapter.getAllEmails();

      expect(emails.map(({ to }) => to)).toEqual([admin.email]);
      expect(emails[0].html).toContain(courseTitle);
    });
  });

  describe("daily check", () => {
    it("announces new versions through the tenant's queued check", async () => {
      await arrangeAdmin();
      await arrangeCourseWithNewerVersion();

      await app.get(ContentMarketplaceUpdateCheckCron).queueDailyCourseUpdateChecks();
      const notices = await waitForOutbox(
        app,
        findCourseUpdateAnnouncements,
        (found) => found.length > 0,
      );

      expect(notices).toHaveLength(1);
    });

    it("does not queue a check for a tenant without marketplace courses", async () => {
      const startedAt = Date.now();

      await app.get(ContentMarketplaceUpdateCheckCron).queueDailyCourseUpdateChecks();

      expect(await findQueuedUpdateChecks(startedAt)).toEqual([]);
    });
  });
});
