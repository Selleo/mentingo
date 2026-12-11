import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { PERMISSIONS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";
import { v5 as uuidv5 } from "uuid";

import { CourseDuplicatedEvent } from "src/events";
import { NATIVE_ARCHIVE_KIND } from "src/native-archive/native-archive.constants";
import {
  createInMemoryNativeArchiveStorage,
  createNativeArchiveCourseSnapshot,
  createNativeArchiveImportInput,
  writeNativeArchiveZip,
} from "src/native-archive/services/__tests__/native-archive-import.e2e-utils";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { contentMarketplaceCourseLineages } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createContentMarketplaceLineageFactory } from "../../../test/factory/content-marketplace-lineage.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import {
  connectTenantToMarketplace,
  FAKE_MARKETPLACE_METHODS,
  startFakeContentMarketplace,
  type FakeContentMarketplace,
} from "../../../test/helpers/content-marketplace-plugin";
import { assignCustomRoleToUserInTests } from "../../../test/helpers/permission-role-helpers";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { dispatchOutbox } from "../../../test/helpers/wait-for-outbox";
import {
  CONTENT_MARKETPLACE_COPY_STATUSES,
  CONTENT_MARKETPLACE_EVENT_TYPES,
} from "../content-marketplace.constants";

import {
  ARCHIVE_CONTENT_TYPE,
  ARCHIVE_FAILURES,
  CORRUPT_ARCHIVE_BYTES,
  FAILED_COPY_CASES,
} from "./content-marketplace-copy.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

type ArchiveFailure = (typeof ARCHIVE_FAILURES)[keyof typeof ARCHIVE_FAILURES];

const ACTOR_PASSWORD = "Marketplace-copy-e2e-1!";

describe("Content marketplace copies and analytics (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let marketplace: FakeContentMarketplace;
  let temporaryDirectory: string;

  beforeAll(async () => {
    const memoryStorage = createInMemoryNativeArchiveStorage();
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [memoryStorage.provider],
    });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    marketplace = await startFakeContentMarketplace();
    temporaryDirectory = await mkdtemp(path.join(tmpdir(), "content-marketplace-copy-e2e-"));
  });

  beforeEach(async () => {
    marketplace.reset();
    await truncateAllTables(dbAdmin, db);
    await runInTenant(() => connectTenantToMarketplace(app, marketplace));
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
    await marketplace.close();
    await app.close();
  });

  const arrangeAdmin = () =>
    runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: ACTOR_PASSWORD })
        .withAdminSettings(db)
        .create({ tenantId }),
    );

  const buildCourseArchive = async (sourceCourseId: UUIDType) => {
    const zipPath = await writeNativeArchiveZip(
      createNativeArchiveImportInput(NATIVE_ARCHIVE_KIND.COURSE, [
        createNativeArchiveCourseSnapshot(sourceCourseId),
      ]),
      temporaryDirectory,
    );

    return readFile(zipPath);
  };

  /** Lets the plugin hand out an acquisition of the listing whose archive the plugin serves as `archiveBytes`. */
  const arrangeAcquisition = (archiveBytes: Buffer | undefined) => {
    const acquisition = {
      listingId: randomUUID(),
      versionId: randomUUID(),
      acquisitionId: randomUUID(),
    };

    marketplace.respondTo(
      FAKE_MARKETPLACE_METHODS.POST,
      `/listings/${acquisition.listingId}/acquisitions`,
      {
        status: 200,
        json: { acquisitionId: acquisition.acquisitionId, versionId: acquisition.versionId },
      },
    );

    if (archiveBytes)
      marketplace.respondTo(
        FAKE_MARKETPLACE_METHODS.GET,
        `/acquisitions/${acquisition.acquisitionId}/archive`,
        { status: 200, bytes: archiveBytes, contentType: ARCHIVE_CONTENT_TYPE },
      );

    return acquisition;
  };

  const arrangeFailingArchive = (failure: ArchiveFailure) =>
    match(failure)
      .with(ARCHIVE_FAILURES.MISSING, () => arrangeAcquisition(undefined))
      .with(ARCHIVE_FAILURES.CORRUPT, () => arrangeAcquisition(Buffer.from(CORRUPT_ARCHIVE_BYTES)))
      .exhaustive();

  const copyListing = (cookie: string, listingId: UUIDType) =>
    request(app.getHttpServer())
      .post(`/api/content-marketplace/listings/${listingId}/copy`)
      .set("Cookie", cookie);

  /** Waits for the copy's import job and delivers the outbox events its outcome published. */
  const waitForCopyToFinish = async (jobId: string) => {
    const queueService = app.get(QueueService);
    const job = await queueService.getQueue(QUEUE_NAMES.NATIVE_ARCHIVE).getJob(jobId);
    if (!job) throw new Error(`Marketplace copy job ${jobId} was not queued`);

    await queueService.waitForJobsCompletion(QUEUE_NAMES.NATIVE_ARCHIVE, [job]);
    await dispatchOutbox(app);
  };

  const findLineage = (courseId: UUIDType) =>
    runInTenant(async () => {
      const [lineage] = await db
        .select({
          listingId: contentMarketplaceCourseLineages.listingId,
          versionId: contentMarketplaceCourseLineages.versionId,
          acquisitionId: contentMarketplaceCourseLineages.acquisitionId,
        })
        .from(contentMarketplaceCourseLineages)
        .where(eq(contentMarketplaceCourseLineages.courseId, courseId));

      return lineage;
    });

  const arrangeCompletedCopy = async () => {
    const sourceCourseId = randomUUID();
    const acquisition = arrangeAcquisition(await buildCourseArchive(sourceCourseId));
    const cookie = await cookieFor(await arrangeAdmin(), app);

    const response = await copyListing(cookie, acquisition.listingId).expect(201);
    await waitForCopyToFinish(response.body.data.jobId);

    return {
      acquisition,
      response,
      copiedCourseId: uuidv5(`native-archive:${sourceCourseId}`, tenantId),
    };
  };

  /** Publishes the event a finished course duplication publishes. */
  const recordCourseDuplication = (sourceCourseId: UUIDType, courseId: UUIDType) =>
    runInTenant(() =>
      app.get(OutboxPublisher).publish(
        new CourseDuplicatedEvent({
          tenantId,
          sourceCourseId,
          courseId,
          actorId: randomUUID(),
          duplicatedAt: new Date().toISOString(),
        }),
      ),
    );

  const arrangeCourse = (originalId: UUIDType | null) =>
    runInTenant(async () => {
      const author = await createUserFactory(db).create({ tenantId });

      return createCourseFactory(db).create({ authorId: author.id, originalId });
    });

  describe("copying a listing", () => {
    it("queues an import of the listing's acquired version", async () => {
      const { acquisition, response } = await arrangeCompletedCopy();

      expect(response.body.data).toEqual({
        jobId: expect.any(String),
        acquisitionId: acquisition.acquisitionId,
      });
      expect(
        marketplace.findRequests(
          FAKE_MARKETPLACE_METHODS.POST,
          `/listings/${acquisition.listingId}/acquisitions`,
        ),
      ).toHaveLength(1);
    });

    it("remembers which listing version the copied course came from", async () => {
      const { acquisition, copiedCourseId } = await arrangeCompletedCopy();

      expect(await findLineage(copiedCourseId)).toEqual({
        listingId: acquisition.listingId,
        versionId: acquisition.versionId,
        acquisitionId: acquisition.acquisitionId,
      });
    });

    it("reports the finished copy to the marketplace", async () => {
      const { acquisition, copiedCourseId } = await arrangeCompletedCopy();

      const events = await marketplace.waitForAnalyticsEvents(1);

      expect(events).toEqual([
        {
          id: expect.any(String),
          type: CONTENT_MARKETPLACE_EVENT_TYPES.COURSE_COPIED,
          occurredAt: expect.any(String),
          acquisitionId: acquisition.acquisitionId,
          status: CONTENT_MARKETPLACE_COPY_STATUSES.IMPORTED,
          courseId: copiedCourseId,
        },
      ]);
    });

    it.each(FAILED_COPY_CASES)(
      "reports a failed copy when the listing's archive $archive",
      async ({ archive }) => {
        const acquisition = arrangeFailingArchive(archive);
        const cookie = await cookieFor(await arrangeAdmin(), app);

        const response = await copyListing(cookie, acquisition.listingId).expect(201);
        await waitForCopyToFinish(response.body.data.jobId);
        const events = await marketplace.waitForAnalyticsEvents(1);

        expect(events).toEqual([
          expect.objectContaining({
            type: CONTENT_MARKETPLACE_EVENT_TYPES.COURSE_COPIED,
            acquisitionId: acquisition.acquisitionId,
            status: CONTENT_MARKETPLACE_COPY_STATUSES.FAILED,
            courseId: null,
          }),
        ]);
      },
    );

    it("refuses a copy by a user who may browse but not create courses", async () => {
      const acquisition = arrangeAcquisition(undefined);
      const browser = await arrangeAdmin();
      await runInTenant(() =>
        assignCustomRoleToUserInTests(db, browser.id, tenantId, [
          PERMISSIONS.CONTENT_MARKETPLACE_BROWSE,
        ]),
      );

      const response = await copyListing(
        await cookieFor(browser, app),
        acquisition.listingId,
      ).expect(403);

      expect(response.body.message).toBe("auth.error.missingPermission");
      expect(
        marketplace.findRequests(
          FAKE_MARKETPLACE_METHODS.POST,
          `/listings/${acquisition.listingId}/acquisitions`,
        ),
      ).toEqual([]);
    });
  });

  describe("duplicating a marketplace course", () => {
    it("gives the duplicate its source course's lineage and reports the duplication", async () => {
      const sourceCourse = await arrangeCourse(randomUUID());
      const sourceLineage = await runInTenant(() =>
        createContentMarketplaceLineageFactory(db).create({ courseId: sourceCourse.id }),
      );
      const duplicate = await arrangeCourse(null);

      await recordCourseDuplication(sourceCourse.id, duplicate.id);
      await dispatchOutbox(app);
      const events = await marketplace.waitForAnalyticsEvents(1);

      expect(await findLineage(duplicate.id)).toEqual({
        listingId: sourceLineage.listingId,
        versionId: sourceLineage.versionId,
        acquisitionId: sourceLineage.acquisitionId,
      });
      expect(events).toEqual([
        {
          id: expect.any(String),
          type: CONTENT_MARKETPLACE_EVENT_TYPES.COURSE_DUPLICATED,
          occurredAt: expect.any(String),
          listingId: sourceLineage.listingId,
          acquisitionId: sourceLineage.acquisitionId,
          courseId: duplicate.id,
          parentCourseId: sourceCourse.id,
        },
      ]);
    });

    it("leaves duplicates of courses that did not come from the marketplace untracked", async () => {
      const sourceCourse = await arrangeCourse(null);
      const duplicate = await arrangeCourse(null);

      await recordCourseDuplication(sourceCourse.id, duplicate.id);
      await dispatchOutbox(app);

      expect(await findLineage(duplicate.id)).toBeUndefined();
    });
  });
});
