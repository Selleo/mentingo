import { randomUUID } from "node:crypto";

import { ENTITY_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { resourceEntity } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createResourceFactory } from "../../../test/factory/resource.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import { createLiveTrainingHelpers } from "../../../test/helpers/live-training";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { truncateAllTables } from "../../../test/helpers/test-helpers";
import { PDF_UPLOAD_FIXTURE } from "../../../test/helpers/upload-fixtures";

import {
  DOWNLOAD_ACCESS_CASES,
  DOWNLOAD_OUTCOMES,
  MATERIAL_READERS,
  MATERIAL_SECTIONS,
  STORAGE_URL_PREFIX,
  TRAINING_PROGRESS,
  UNKNOWN_MATERIAL_SECTION,
  UPLOAD_REJECTIONS,
  UPLOAD_REJECTION_CASES,
  UPLOAD_SECTION_CASES,
} from "./live-training-materials.scenarios";

import type { MaterialReader, UploadRejection } from "./live-training-materials.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { LiveTrainingResourceRelationshipType } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

describe("Live training materials (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let enrollment: ReturnType<typeof createCourseEnrollmentHelpers>;
  let helpers: ReturnType<typeof createLiveTrainingHelpers>;
  const s3ServiceDouble = createS3ServiceDouble();

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      manualAutomationEmails: true,
      customProviders: [provideS3ServiceDouble(s3ServiceDouble)],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    enrollment = createCourseEnrollmentHelpers({ app, db, runInTenant });
    helpers = createLiveTrainingHelpers({ app, db, runInTenant });
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    resetS3ServiceDouble(s3ServiceDouble, {
      body: PDF_UPLOAD_FIXTURE.body,
      contentType: PDF_UPLOAD_FIXTURE.contentType,
      etag: "stored-handout-etag",
    });
    await helpers.enableLiveTraining();
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterAll(async () => {
    await app.close();
  });

  /** A training an admin organizes for a course, with one enrolled and one outside learner. */
  const arrangeCourseTraining = async () => {
    const organizer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const enrolledLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const unenrolledLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const course = await helpers.arrangeCourse(organizer.user.id);
    await helpers.arrangeEnrollment(enrolledLearner.user.id, course.id);
    const liveTrainingId = await helpers.arrangeLiveTraining(organizer, {
      linkedCourseIds: [course.id],
    });

    return { organizer, enrolledLearner, unenrolledLearner, liveTrainingId };
  };

  type CourseTraining = Awaited<ReturnType<typeof arrangeCourseTraining>>;

  const readerOf = (training: CourseTraining, reader: MaterialReader): SignedInUser =>
    match(reader)
      .with(MATERIAL_READERS.ORGANIZER, () => training.organizer)
      .with(MATERIAL_READERS.ENROLLED_LEARNER, () => training.enrolledLearner)
      .with(MATERIAL_READERS.UNENROLLED_LEARNER, () => training.unenrolledLearner)
      .exhaustive();

  const uploadMaterial = (actor: SignedInUser, liveTrainingId: UUIDType, section: string) =>
    helpers
      .sendAs(
        actor,
        request(app.getHttpServer()).post(`/api/live-training/${liveTrainingId}/resources`),
      )
      .field("relationshipType", section)
      .field("language", SUPPORTED_LANGUAGES.EN)
      .attach("file", PDF_UPLOAD_FIXTURE.body, {
        filename: PDF_UPLOAD_FIXTURE.filename,
        contentType: PDF_UPLOAD_FIXTURE.contentType,
      });

  const arrangeMaterial = (
    liveTrainingId: UUIDType,
    section: LiveTrainingResourceRelationshipType,
  ) =>
    runInTenant(() =>
      createResourceFactory(db)
        .linkedTo({
          entityId: liveTrainingId,
          entityType: ENTITY_TYPES.LIVE_TRAINING,
          relationshipType: section,
        })
        .create({
          reference: `live_training/materials/${randomUUID()}.pdf`,
          contentType: PDF_UPLOAD_FIXTURE.contentType,
        }),
    );

  const materialPath = (liveTrainingId: UUIDType, resourceId: UUIDType) =>
    `/api/live-training/${liveTrainingId}/resources/${resourceId}`;

  const findMaterialLinks = (liveTrainingId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          resourceId: resourceEntity.resourceId,
          relationshipType: resourceEntity.relationshipType,
        })
        .from(resourceEntity)
        .where(eq(resourceEntity.entityId, liveTrainingId)),
    );

  describe("uploading", () => {
    it.each(UPLOAD_SECTION_CASES)("stores an uploaded handout for $title", async ({ section }) => {
      const training = await arrangeCourseTraining();

      const response = await uploadMaterial(
        training.organizer,
        training.liveTrainingId,
        section,
      ).expect(201);

      expect(response.body.data).toEqual({
        resourceId: expect.any(String),
        title: PDF_UPLOAD_FIXTURE.filename,
        description: PDF_UPLOAD_FIXTURE.filename,
        contentType: PDF_UPLOAD_FIXTURE.contentType,
        size: PDF_UPLOAD_FIXTURE.body.length,
        relationshipType: section,
      });
      expect(await findMaterialLinks(training.liveTrainingId)).toEqual([
        { resourceId: response.body.data.resourceId, relationshipType: section },
      ]);
      expect(s3ServiceDouble.uploadFile).toHaveBeenCalledWith(
        PDF_UPLOAD_FIXTURE.body,
        expect.any(String),
        PDF_UPLOAD_FIXTURE.contentType,
      );
    });

    it.each(UPLOAD_REJECTION_CASES)(
      "refuses an upload when $title",
      async ({ rejection, status, message }) => {
        const training = await arrangeCourseTraining();
        const { uploader, section } = await arrangeUploadRejection(rejection, training);

        const response = await uploadMaterial(uploader, training.liveTrainingId, section);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status,
          message,
        });
        expect(await findMaterialLinks(training.liveTrainingId)).toEqual([]);
        expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
      },
    );
  });

  const arrangeUploadRejection = (rejection: UploadRejection, training: CourseTraining) =>
    match(rejection)
      .with(UPLOAD_REJECTIONS.UNKNOWN_SECTION, async () => ({
        uploader: training.organizer,
        section: UNKNOWN_MATERIAL_SECTION,
      }))
      .with(UPLOAD_REJECTIONS.RUNNING_SESSION, async () => {
        await helpers.arrangeStartedSession(training.organizer, training.liveTrainingId);

        return { uploader: training.organizer, section: MATERIAL_SECTIONS.BEFORE };
      })
      .with(UPLOAD_REJECTIONS.UNRELATED_TRAINER, async () => ({
        uploader: await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER),
        section: MATERIAL_SECTIONS.BEFORE,
      }))
      .exhaustive();

  describe("downloading", () => {
    it.each(DOWNLOAD_ACCESS_CASES)(
      "the $reader $outcome a $handout handout while the training is $progress",
      async ({ reader, outcome, section, progress }) => {
        const training = await arrangeCourseTraining();
        const material = await arrangeMaterial(training.liveTrainingId, section);
        await match(progress)
          .with(TRAINING_PROGRESS.UPCOMING, async () => undefined)
          .with(TRAINING_PROGRESS.ENDED, async () => {
            const sessionId = await helpers.arrangeStartedSession(
              training.organizer,
              training.liveTrainingId,
            );
            await helpers
              .endSession(training.organizer, training.liveTrainingId, sessionId)
              .expect(201);
          })
          .exhaustive();

        const response = await helpers
          .sendAs(
            readerOf(training, reader),
            request(app.getHttpServer()).get(
              `${materialPath(training.liveTrainingId, material.id)}/download`,
            ),
          )
          .query({ language: SUPPORTED_LANGUAGES.EN });

        expect({ status: response.status, url: response.body.data?.url }).toEqual(
          match(outcome)
            .with(DOWNLOAD_OUTCOMES.DOWNLOADS, () => ({
              status: 200,
              url: `${STORAGE_URL_PREFIX}${material.reference}`,
            }))
            .with(DOWNLOAD_OUTCOMES.CANNOT_FIND, () => ({ status: 404, url: undefined }))
            .exhaustive(),
        );
      },
    );
  });

  describe("removing", () => {
    const removeMaterial = (actor: SignedInUser, liveTrainingId: UUIDType, resourceId: UUIDType) =>
      helpers
        .sendAs(
          actor,
          request(app.getHttpServer()).delete(materialPath(liveTrainingId, resourceId)),
        )
        .query({ language: SUPPORTED_LANGUAGES.EN });

    it("detaches a handout from the training", async () => {
      const training = await arrangeCourseTraining();
      const material = await arrangeMaterial(training.liveTrainingId, MATERIAL_SECTIONS.BEFORE);

      const response = await removeMaterial(
        training.organizer,
        training.liveTrainingId,
        material.id,
      ).expect(200);

      expect(response.body.data).toEqual({ message: "liveTrainingView.files.toast.removed" });
      expect(await findMaterialLinks(training.liveTrainingId)).toEqual([]);
      const details = await helpers
        .getLiveTraining(training.enrolledLearner, training.liveTrainingId)
        .expect(200);
      expect(details.body.data.materials).toEqual({ before: [], after: [] });
    });

    it("reports a handout that is not attached to the training as missing", async () => {
      const training = await arrangeCourseTraining();

      const response = await removeMaterial(
        training.organizer,
        training.liveTrainingId,
        randomUUID(),
      ).expect(404);

      expect(response.body.message).toBe("liveTraining.errors.resourceNotFound");
    });
  });
});
