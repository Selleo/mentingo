import {
  SCORM_IMPORT_ACTION,
  SCORM_IMPORT_SOCKET,
  SCORM_PACKAGE_ENTITY_TYPE,
  SCORM_PACKAGE_STATUS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { S3Service } from "src/s3/s3.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { courses, lessons, scormPackages, scormScos } from "src/storage/schema";
import { StripeService } from "src/stripe/stripe.service";
import { WsGateway } from "src/websocket";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCategoryFactory } from "../../../test/factory/category.factory";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { InMemoryS3Service } from "../../../test/helpers/in-memory-s3-service";
import {
  buildEmptyZip,
  buildMinimalScormPackage,
  buildPackageWithoutManifest,
  buildScormZip,
  buildScormZipWithRepeatedEntry,
  renderScormManifest,
  SCORM_FIXTURE_FILENAME,
} from "../../../test/helpers/scorm-packages";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { ScormQueueService } from "../scorm-queue.service";
import { SCORM_TUS_VERSION } from "../scorm-tus-upload.constants";

import {
  INVALID_BUFFERED_PACKAGES,
  INVALID_STREAMED_PACKAGES,
  NESTED_MANIFEST_PACKAGE,
  SCORM_PACKAGE_KIND,
  SINGLE_SCO_MANIFEST,
  SINGLE_SCO_PACKAGE_FILES,
} from "./scorm-import.scenarios";

import type { InvalidScormPackageScenario } from "./scorm-import.scenarios";
import type { InitScormImportResponse } from "../schemas/scormImport.schema";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";
import type { UserWithCredentials } from "test/factory/user.factory";

jest.mock("load-esm", () => ({
  loadEsm: jest.fn(async () => ({
    fileTypeFromBuffer: async (buffer: Buffer) => {
      if (buffer.subarray(0, 2).toString("utf-8") === "PK") {
        return { mime: "application/zip", ext: "zip" };
      }

      return undefined;
    },
  })),
}));

const PASSWORD = "Password123@";
const TUS_CONTENT_TYPE = "application/offset+octet-stream";

const stripeServiceStub = {
  createProduct: async () => ({ productId: "prod_scorm_import", priceId: "price_scorm_import" }),
};

const importStatusEventSchema = Type.Object({
  action: Type.String(),
  status: Type.String(),
  courseId: Type.Optional(Type.String()),
  lessonId: Type.Optional(Type.String()),
  packageId: Type.String(),
  language: Type.String(),
  messageKey: Type.String(),
});

type ImportStatusEvent = Static<typeof importStatusEventSchema>;

const isImportStatusEvent = (payload: unknown): payload is ImportStatusEvent =>
  Value.Check(importStatusEventSchema, payload);

const buildInvalidPackage = (scenario: InvalidScormPackageScenario) =>
  match(scenario)
    .with({ packageKind: SCORM_PACKAGE_KIND.EMPTY_ARCHIVE }, () => buildEmptyZip())
    .with({ packageKind: SCORM_PACKAGE_KIND.WITHOUT_MANIFEST }, () => buildPackageWithoutManifest())
    .with({ packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST }, ({ manifest }) =>
      buildScormZip({
        "imsmanifest.xml": renderScormManifest(manifest),
        ...SINGLE_SCO_PACKAGE_FILES,
      }),
    )
    .with(
      { packageKind: SCORM_PACKAGE_KIND.WITH_REPEATED_ENTRY },
      ({ repeatedEntryName, repeatCount }) =>
        buildScormZipWithRepeatedEntry(
          {
            "imsmanifest.xml": renderScormManifest(SINGLE_SCO_MANIFEST),
            ...SINGLE_SCO_PACKAGE_FILES,
          },
          repeatedEntryName,
          repeatCount,
        ),
    )
    .exhaustive();

describe("SCORM import (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let s3Service: InMemoryS3Service;
  let userFactory: ReturnType<typeof createUserFactory>;
  let categoryFactory: ReturnType<typeof createCategoryFactory>;
  let courseFactory: ReturnType<typeof createCourseFactory>;
  let chapterFactory: ReturnType<typeof createChapterFactory>;

  const createAdmin = () =>
    userFactory
      .withCredentials({ password: PASSWORD })
      .withAdminSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.ADMIN });

  const waitFor = async <T>(probe: () => Promise<T | undefined>, description: string) => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const value = await probe();
      if (value !== undefined) return value;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    throw new Error(`Timed out waiting for ${description}`);
  };

  const findPackage = async (packageId: string) => {
    const [scormPackage] = await db
      .select()
      .from(scormPackages)
      .where(eq(scormPackages.id, packageId));
    return scormPackage;
  };

  const waitForPackageReady = (packageId: string) =>
    waitFor(async () => {
      const scormPackage = await findPackage(packageId);
      return scormPackage?.status === SCORM_PACKAGE_STATUS.READY ? scormPackage : undefined;
    }, `package ${packageId} to become ready`);

  const spyOnImportStatuses = (userId: string) => {
    const emitSpy = jest.spyOn(app.get(WsGateway), "emitToUser");

    return () =>
      emitSpy.mock.calls
        .filter(
          ([recipientId, event]) =>
            recipientId === userId && event === SCORM_IMPORT_SOCKET.EVENTS.STATUS_CHANGED,
        )
        .map(([, , payload]) => payload)
        .filter(isImportStatusEvent);
  };

  const waitForImportStatus = (readStatuses: () => ImportStatusEvent[], status: string) =>
    waitFor(
      async () => readStatuses().find((event) => event.status === status),
      `import status ${status}`,
    );

  const createCourseMetadata = async () => {
    const category = await categoryFactory.create();
    return {
      title: "TUS SCORM Course",
      description: "Imported through TUS",
      categoryId: category.id,
      language: "en",
      status: "published",
    };
  };

  const createEmptyChapter = async (admin: UserWithCredentials) => {
    const course = await courseFactory.create({
      authorId: admin.id,
      availableLocales: ["en", "pl"],
      thumbnailS3Key: null,
    });
    const chapter = await chapterFactory.create({
      authorId: admin.id,
      courseId: course.id,
      lessonCount: 0,
    });
    return { course, chapter };
  };

  const initTusImport = async (
    cookies: string,
    importRequest: Record<string, unknown>,
    packageBuffer: Buffer,
  ) => {
    const response = await request(app.getHttpServer())
      .post("/api/scorm/import/init")
      .set("Cookie", cookies)
      .send({
        filename: SCORM_FIXTURE_FILENAME,
        sizeBytes: packageBuffer.length,
        mimeType: "application/zip",
        ...importRequest,
      })
      .expect(201);

    const upload: InitScormImportResponse = response.body;

    return upload;
  };

  const createTusUpload = (cookies: string, uploadId: string) =>
    request(app.getHttpServer())
      .post("/api/scorm/import/tus")
      .set("Cookie", cookies)
      .set("Tus-Resumable", SCORM_TUS_VERSION)
      .set("Upload-Metadata", `uploadId ${Buffer.from(uploadId).toString("base64")}`);

  const patchTusUpload = (cookies: string, packageId: string, offset: number, chunk: Buffer) =>
    request(app.getHttpServer())
      .patch(`/api/scorm/import/tus/${packageId}`)
      .set("Cookie", cookies)
      .set("Tus-Resumable", SCORM_TUS_VERSION)
      .set("Upload-Offset", String(offset))
      .set("Content-Type", TUS_CONTENT_TYPE)
      .send(chunk);

  const completeTusImport = (cookies: string, packageId: string) =>
    request(app.getHttpServer())
      .post(`/api/scorm/import/${packageId}/complete`)
      .set("Cookie", cookies);

  const importThroughTus = async (
    cookies: string,
    importRequest: Record<string, unknown>,
    packageBuffer = buildMinimalScormPackage(),
  ) => {
    const upload = await initTusImport(cookies, importRequest, packageBuffer);

    await createTusUpload(cookies, upload.uploadId).expect(201);
    await patchTusUpload(cookies, upload.packageId, 0, packageBuffer).expect(204);

    return { upload, completion: await completeTusImport(cookies, upload.packageId) };
  };

  const importLessonThroughMultipart = (
    cookies: string,
    chapterId: string,
    packageBuffer: Buffer,
  ) =>
    request(app.getHttpServer())
      .post("/api/scorm/lesson")
      .set("Cookie", cookies)
      .field("chapterId", chapterId)
      .field("title", "Imported SCORM Lesson")
      .field("language", "en")
      .attach("scormPackage", packageBuffer, {
        filename: SCORM_FIXTURE_FILENAME,
        contentType: "application/zip",
      });

  const failExtractedUploads = () => {
    const uploadFile = s3Service.uploadFile.bind(s3Service);

    jest.spyOn(s3Service, "uploadFile").mockImplementation(async (body, key, contentType) => {
      if (key.includes("/extracted/") && key.endsWith("index.html")) {
        throw new Error("Simulated storage outage");
      }
      return uploadFile(body, key, contentType);
    });
  };

  const packageStorageKeys = () => s3Service.listKeys().filter((key) => key.includes("/scorm/"));

  beforeAll(async () => {
    s3Service = new InMemoryS3Service();
    const e2e = await createE2ETest([
      { provide: S3Service, useValue: s3Service },
      { provide: StripeService, useValue: stripeServiceStub },
    ]);

    app = e2e.app;
    db = app.get(DB);
    baseDb = app.get(DB_ADMIN);
    userFactory = createUserFactory(db);
    categoryFactory = createCategoryFactory(db);
    courseFactory = createCourseFactory(db);
    chapterFactory = createChapterFactory(db);
  });

  const resetTestState = async () => {
    jest.restoreAllMocks();
    s3Service.clear();
    await truncateAllTables(baseDb, db);
  };

  beforeEach(resetTestState);
  afterEach(resetTestState);

  afterAll(async () => {
    await app.close();
  });

  describe("TUS upload", () => {
    it("imports a course and extracts the package in the worker", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const readStatuses = spyOnImportStatuses(admin.id);

      const { upload, completion } = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.CREATE_COURSE,
        metadata: await createCourseMetadata(),
      });

      expect(completion.status).toBe(201);
      expect(completion.body.data).toEqual(
        expect.objectContaining({
          packageId: upload.packageId,
          fileName: SCORM_FIXTURE_FILENAME,
          mimeType: "application/zip",
          scoCount: 1,
        }),
      );

      const courseId: string = completion.body.data.id;
      const readyPackage = await waitForPackageReady(upload.packageId);
      const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
      const [sco] = await db
        .select()
        .from(scormScos)
        .where(eq(scormScos.packageId, upload.packageId));

      expect(course.status).toBe("published");
      expect(readyPackage.entityType).toBe(SCORM_PACKAGE_ENTITY_TYPE.COURSE);
      expect(readyPackage.entityId).toBe(courseId);
      expect(sco.title).toBe("Launchable SCO");

      const extractedPrefix = readyPackage.extractedFilesReference;
      expect(s3Service.listKeys(extractedPrefix)).toEqual([
        `${extractedPrefix}/imsmanifest.xml`,
        `${extractedPrefix}/index.html`,
        `${extractedPrefix}/scripts/runtime.js`,
      ]);
      expect(s3Service.hasFile(readyPackage.originalFileReference)).toBe(true);
      expect(packageStorageKeys().some((key) => key.includes("/staged/"))).toBe(false);
      expect(
        (await s3Service.getFileStream(`${extractedPrefix}/index.html`)).contentType,
      ).toContain("text/html");

      const readyStatus = await waitForImportStatus(readStatuses, SCORM_PACKAGE_STATUS.READY);
      expect(readStatuses().map((event) => event.status)).toEqual([
        SCORM_PACKAGE_STATUS.PROCESSING,
        SCORM_PACKAGE_STATUS.READY,
      ]);
      expect(readyStatus).toEqual(
        expect.objectContaining({
          action: SCORM_IMPORT_ACTION.CREATE_COURSE,
          courseId,
          packageId: upload.packageId,
          language: "en",
          messageKey: SCORM_IMPORT_SOCKET.MESSAGE_KEYS.READY,
        }),
      );
    });

    it("creates a lesson and attaches a second language package", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { chapter } = await createEmptyChapter(admin);

      const lessonImport = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.CREATE_LESSON,
        metadata: { chapterId: chapter.id, title: "TUS lesson", language: "en" },
      });
      expect(lessonImport.completion.status).toBe(201);

      const lessonId: string = lessonImport.completion.body.data.id;
      await waitForPackageReady(lessonImport.upload.packageId);

      const attachImport = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
        lessonId,
        metadata: { title: "Lekcja TUS", language: "pl" },
      });
      expect(attachImport.completion.status).toBe(201);
      expect(attachImport.completion.body.data.id).toBe(lessonId);
      await waitForPackageReady(attachImport.upload.packageId);

      const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
      const lessonPackages = await db
        .select()
        .from(scormPackages)
        .where(
          and(
            eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.LESSON),
            eq(scormPackages.entityId, lessonId),
          ),
        );

      expect(lesson.chapterId).toBe(chapter.id);
      expect(lesson.type).toBe("scorm");
      expect(lessonPackages.map((scormPackage) => scormPackage.language).sort()).toEqual([
        "en",
        "pl",
      ]);
    });

    it("rejects attaching a second package in a language the lesson already has", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { chapter } = await createEmptyChapter(admin);

      const lessonImport = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.CREATE_LESSON,
        metadata: { chapterId: chapter.id, title: "TUS lesson", language: "en" },
      });
      const lessonId: string = lessonImport.completion.body.data.id;
      await waitForPackageReady(lessonImport.upload.packageId);

      const duplicateImport = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
        lessonId,
        metadata: { title: "Duplicate", language: "en" },
      });

      expect(duplicateImport.completion.status).toBe(400);
      expect(duplicateImport.completion.body.message).toBe(
        "adminScorm.errors.packageAlreadyAttached",
      );
      expect(await findPackage(lessonImport.upload.packageId)).toBeDefined();
    });

    it("keeps upload sessions private to the user who started them", async () => {
      const owner = await createAdmin();
      const otherAdmin = await createAdmin();
      const ownerCookies = await cookieFor(owner, app);
      const otherCookies = await cookieFor(otherAdmin, app);
      const packageBuffer = buildMinimalScormPackage();
      const upload = await initTusImport(
        ownerCookies,
        { action: SCORM_IMPORT_ACTION.CREATE_COURSE, metadata: await createCourseMetadata() },
        packageBuffer,
      );

      const createResponse = await createTusUpload(otherCookies, upload.uploadId).expect(400);
      expect(createResponse.body.message).toBe("adminScorm.errors.uploadSessionNotFound");

      await request(app.getHttpServer())
        .head(`/api/scorm/import/tus/${upload.packageId}`)
        .set("Cookie", otherCookies)
        .set("Tus-Resumable", SCORM_TUS_VERSION)
        .expect(400);

      const patchResponse = await patchTusUpload(
        otherCookies,
        upload.packageId,
        0,
        packageBuffer,
      ).expect(403);
      expect(patchResponse.body.message).toBe("adminScorm.errors.uploadForbidden");

      await completeTusImport(otherCookies, upload.packageId).expect(403);
    });

    it("reports the current offset and refuses to complete an unfinished upload", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const packageBuffer = buildMinimalScormPackage();
      const upload = await initTusImport(
        cookies,
        { action: SCORM_IMPORT_ACTION.CREATE_COURSE, metadata: await createCourseMetadata() },
        packageBuffer,
      );

      const unsupportedVersion = await request(app.getHttpServer())
        .post("/api/scorm/import/tus")
        .set("Cookie", cookies)
        .expect(400);
      expect(unsupportedVersion.body.message).toBe("adminScorm.errors.unsupportedTusVersion");

      const created = await createTusUpload(cookies, upload.uploadId).expect(201);
      expect(created.headers.location).toBe(`/api/scorm/import/tus/${upload.packageId}`);

      const conflict = await patchTusUpload(cookies, upload.packageId, 7, packageBuffer).expect(
        409,
      );
      expect(conflict.headers["upload-offset"]).toBe("0");

      const incomplete = await completeTusImport(cookies, upload.packageId).expect(400);
      expect(incomplete.body.message).toBe("adminScorm.errors.uploadIncomplete");

      await patchTusUpload(cookies, upload.packageId, 0, packageBuffer).expect(204);

      const head = await request(app.getHttpServer())
        .head(`/api/scorm/import/tus/${upload.packageId}`)
        .set("Cookie", cookies)
        .set("Tus-Resumable", SCORM_TUS_VERSION)
        .expect(200);
      expect(head.headers["upload-offset"]).toBe(String(packageBuffer.length));
      expect(head.headers["upload-length"]).toBe(String(packageBuffer.length));
    });

    it.each(INVALID_STREAMED_PACKAGES)(
      "rejects $reason at completion without creating a course",
      async (scenario) => {
        const admin = await createAdmin();
        const cookies = await cookieFor(admin, app);

        const { completion } = await importThroughTus(
          cookies,
          { action: SCORM_IMPORT_ACTION.CREATE_COURSE, metadata: await createCourseMetadata() },
          buildInvalidPackage(scenario),
        );

        expect(completion.status).toBe(400);
        expect(completion.body.message).toBe(scenario.expectedMessage);
        expect(await db.select().from(courses)).toHaveLength(0);
        expect(await db.select().from(scormPackages)).toHaveLength(0);
      },
    );

    it("rolls back the course and stored files when extraction fails in the worker", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const readStatuses = spyOnImportStatuses(admin.id);
      failExtractedUploads();

      const { upload, completion } = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.CREATE_COURSE,
        metadata: await createCourseMetadata(),
      });

      expect(completion.status).toBe(201);

      const failedStatus = await waitForImportStatus(readStatuses, SCORM_PACKAGE_STATUS.FAILED);

      expect(failedStatus).toEqual(
        expect.objectContaining({
          action: SCORM_IMPORT_ACTION.CREATE_COURSE,
          packageId: upload.packageId,
          messageKey: SCORM_IMPORT_SOCKET.MESSAGE_KEYS.FAILED_COURSE,
        }),
      );
      expect(await db.select().from(courses)).toHaveLength(0);
      expect(await findPackage(upload.packageId)).toBeUndefined();
      expect(packageStorageKeys()).toEqual([]);
    });

    it("keeps existing lesson packages when attaching another language fails in the worker", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { chapter } = await createEmptyChapter(admin);

      const lessonImport = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.CREATE_LESSON,
        metadata: { chapterId: chapter.id, title: "TUS lesson", language: "en" },
      });
      const lessonId: string = lessonImport.completion.body.data.id;
      await waitForPackageReady(lessonImport.upload.packageId);

      const readStatuses = spyOnImportStatuses(admin.id);
      failExtractedUploads();

      const attachImport = await importThroughTus(cookies, {
        action: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
        lessonId,
        metadata: { title: "Lekcja TUS", language: "pl" },
      });
      expect(attachImport.completion.status).toBe(201);

      const failedStatus = await waitForImportStatus(readStatuses, SCORM_PACKAGE_STATUS.FAILED);

      expect(failedStatus.messageKey).toBe(SCORM_IMPORT_SOCKET.MESSAGE_KEYS.FAILED_LESSON);
      expect(await findPackage(attachImport.upload.packageId)).toBeUndefined();
      expect(await findPackage(lessonImport.upload.packageId)).toEqual(
        expect.objectContaining({ status: SCORM_PACKAGE_STATUS.READY, language: "en" }),
      );
    });
  });

  describe("multipart upload failures", () => {
    const attachThroughMultipart = (cookies: string, lessonId: string) =>
      request(app.getHttpServer())
        .patch(`/api/scorm/lesson/${lessonId}/package`)
        .set("Cookie", cookies)
        .field("title", "Lekcja SCORM")
        .field("language", "pl")
        .attach("scormPackage", buildMinimalScormPackage(), {
          filename: SCORM_FIXTURE_FILENAME,
          contentType: "application/zip",
        });

    const importReadyLesson = async (admin: UserWithCredentials, cookies: string) => {
      const { chapter } = await createEmptyChapter(admin);
      const response = await importLessonThroughMultipart(
        cookies,
        chapter.id,
        buildMinimalScormPackage(),
      ).expect(201);
      const lessonId: string = response.body.data.id;
      const [englishPackage] = await db
        .select()
        .from(scormPackages)
        .where(eq(scormPackages.entityId, lessonId));
      await waitForPackageReady(englishPackage.id);

      return { lessonId, englishPackageId: englishPackage.id };
    };

    const lessonPackageLanguages = async (lessonId: string) =>
      (await db.select().from(scormPackages).where(eq(scormPackages.entityId, lessonId)))
        .map((scormPackage) => scormPackage.language)
        .sort();

    it("keeps the lesson and its other packages when attaching fails in the worker", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { lessonId, englishPackageId } = await importReadyLesson(admin, cookies);
      const readStatuses = spyOnImportStatuses(admin.id);
      failExtractedUploads();

      await attachThroughMultipart(cookies, lessonId).expect(200);
      await waitForImportStatus(readStatuses, SCORM_PACKAGE_STATUS.FAILED);
      await waitFor(
        async () => ((await lessonPackageLanguages(lessonId)).length === 1 ? true : undefined),
        "the failed package to be removed",
      );

      expect(await lessonPackageLanguages(lessonId)).toEqual(["en"]);
      expect(await findPackage(englishPackageId)).toEqual(
        expect.objectContaining({ status: SCORM_PACKAGE_STATUS.READY }),
      );
    });

    it("keeps the lesson and its other packages when queueing the attach fails", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { lessonId } = await importReadyLesson(admin, cookies);
      jest
        .spyOn(app.get(ScormQueueService), "enqueueImportJob")
        .mockRejectedValue(new Error("Simulated queue outage"));

      await attachThroughMultipart(cookies, lessonId).expect(500);

      expect(await db.select().from(lessons).where(eq(lessons.id, lessonId))).toHaveLength(1);
      expect(await lessonPackageLanguages(lessonId)).toEqual(["en"]);
      expect(packageStorageKeys().some((key) => key.includes("/staged/"))).toBe(false);
    });

    it("rolls back the course and stored files when extraction fails in the worker", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const metadata = await createCourseMetadata();
      const readStatuses = spyOnImportStatuses(admin.id);
      failExtractedUploads();

      const response = await request(app.getHttpServer())
        .post("/api/scorm/course")
        .set("Cookie", cookies)
        .field("title", metadata.title)
        .field("description", metadata.description)
        .field("categoryId", metadata.categoryId)
        .field("language", metadata.language)
        .attach("scormPackage", buildMinimalScormPackage(), {
          filename: SCORM_FIXTURE_FILENAME,
          contentType: "application/zip",
        })
        .expect(201);

      const failedStatus = await waitForImportStatus(readStatuses, SCORM_PACKAGE_STATUS.FAILED);

      expect(failedStatus).toEqual(
        expect.objectContaining({
          action: SCORM_IMPORT_ACTION.CREATE_COURSE,
          courseId: response.body.data.id,
          messageKey: SCORM_IMPORT_SOCKET.MESSAGE_KEYS.FAILED_COURSE,
        }),
      );
      await waitFor(
        async () => ((await db.select().from(courses)).length === 0 ? true : undefined),
        "the imported course to be removed",
      );
      expect(await db.select().from(scormPackages)).toHaveLength(0);
      expect(packageStorageKeys()).toEqual([]);
    });

    it("removes the created lesson when extraction fails in the worker", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { chapter } = await createEmptyChapter(admin);
      const readStatuses = spyOnImportStatuses(admin.id);
      failExtractedUploads();

      const response = await importLessonThroughMultipart(
        cookies,
        chapter.id,
        buildMinimalScormPackage(),
      ).expect(201);

      const failedStatus = await waitForImportStatus(readStatuses, SCORM_PACKAGE_STATUS.FAILED);

      expect(failedStatus).toEqual(
        expect.objectContaining({
          action: SCORM_IMPORT_ACTION.CREATE_LESSON,
          lessonId: response.body.data.id,
          messageKey: SCORM_IMPORT_SOCKET.MESSAGE_KEYS.FAILED_LESSON,
        }),
      );
      await waitFor(
        async () => ((await db.select().from(lessons)).length === 0 ? true : undefined),
        "the imported lesson to be removed",
      );
      expect(await db.select().from(scormPackages)).toHaveLength(0);
      expect(packageStorageKeys()).toEqual([]);
    });
  });

  describe("manifest parsing", () => {
    it("imports nested items from the default organization with xml:base, parameters and dependencies", async () => {
      const admin = await createAdmin();
      const cookies = await cookieFor(admin, app);
      const { chapter } = await createEmptyChapter(admin);
      const packageBuffer = buildScormZip({
        [NESTED_MANIFEST_PACKAGE.manifestPath]: renderScormManifest(
          NESTED_MANIFEST_PACKAGE.manifest,
        ),
        ...NESTED_MANIFEST_PACKAGE.files,
      });

      const response = await importLessonThroughMultipart(
        cookies,
        chapter.id,
        packageBuffer,
      ).expect(201);
      const [scormPackage] = await db
        .select()
        .from(scormPackages)
        .where(eq(scormPackages.entityId, response.body.data.id));
      const scos = (
        await db.select().from(scormScos).where(eq(scormScos.packageId, scormPackage.id))
      ).sort((firstSco, secondSco) => firstSco.displayOrder - secondSco.displayOrder);

      expect(scos).toMatchObject(NESTED_MANIFEST_PACKAGE.expectedScos);
      expect(scos[0].launchPath).toBe(
        `${scormPackage.extractedFilesReference}${NESTED_MANIFEST_PACKAGE.expectedFirstLaunchSuffix}`,
      );
    });

    it.each(INVALID_BUFFERED_PACKAGES)(
      "rejects $reason without creating a lesson",
      async (scenario) => {
        const admin = await createAdmin();
        const cookies = await cookieFor(admin, app);
        const { chapter } = await createEmptyChapter(admin);

        const response = await importLessonThroughMultipart(
          cookies,
          chapter.id,
          buildInvalidPackage(scenario),
        ).expect(400);

        expect(response.body.message).toBe(scenario.expectedMessage);
        expect(await db.select().from(lessons)).toHaveLength(0);
        expect(packageStorageKeys()).toEqual([]);
      },
    );
  });
});
