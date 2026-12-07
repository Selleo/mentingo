import { faker } from "@faker-js/faker";
import {
  COURSE_ORIGIN_TYPES,
  COURSE_STATUSES,
  ENTITY_TYPES,
  LESSON_TYPES,
  MAX_COURSE_TRAILER_VIDEO_SIZE_BYTES,
  MAX_VIDEO_FILE_SIZE_BYTES,
  SYSTEM_ROLE_SLUGS,
  VIDEO_PROVIDERS,
  VIDEO_UPLOAD_STATUS,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { RESOURCE_RELATIONSHIP_TYPES, TUS_VERSION } from "src/file/file.constants";
import { BUNNY_WEBHOOK_VIDEO_STATUSES } from "src/file/video-metadata.constants";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { chapters } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createArticleFactory } from "../../../test/factory/article.factory";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import { createNewsFactory } from "../../../test/factory/news.factory";
import {
  createResourceEntityFactory,
  createResourceFactory,
} from "../../../test/factory/resource.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import {
  createBunnyStreamServiceDouble,
  provideBunnyStreamServiceDouble,
  resetBunnyStreamServiceDouble,
} from "../../../test/helpers/bunny-stream-service-double";
import { COURSE_ENROLLMENT_TABLES } from "../../../test/helpers/course-enrollment";
import { createLessonHelpers } from "../../../test/helpers/lesson";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { truncateTables } from "../../../test/helpers/test-helpers";
import {
  MP4_UPLOAD_FIXTURE,
  PDF_UPLOAD_FIXTURE,
  createPngUploadFixture,
} from "../../../test/helpers/upload-fixtures";

import {
  BUNNY_PLAYBACK_URL,
  BUNNY_THUMBNAIL_URL,
  BUNNY_TUS_ENDPOINT,
  BUNNY_UPLOAD_WEBHOOK_CASES,
  BUNNY_WEBHOOK_REJECTION_KINDS,
  BUNNY_WEBHOOK_REJECTIONS,
  BUNNY_WEBHOOK_SIGNATURE_HEADERS,
  FINAL_CHUNK_SIZE_BYTES,
  GENERIC_UPLOAD_REJECTION_KINDS,
  GENERIC_UPLOAD_REJECTIONS,
  LESSON_THUMBNAIL_ACCESS_CASES,
  MULTIPART_PART_SIZE_BYTES,
  STORED_IMAGE_ETAG,
  THUMBNAIL_VIEWERS,
  TUS_REJECTION_KINDS,
  TUS_REJECTIONS,
  UNKNOWN_BINARY_CONTENT,
  UNSUPPORTED_VIDEO_URL,
  VIDEO_INIT_REJECTION_KINDS,
  VIDEO_INIT_REJECTIONS,
  VIDEO_UPLOAD_AUTHORIZATION_CASES,
  VIDEO_UPLOAD_TARGETS,
  YOUTUBE_VIDEO_ID,
} from "./file-uploads.scenarios";

import type {
  BunnyWebhookRejectionKind,
  GenericUploadRejectionKind,
  ThumbnailViewer,
  TusRejectionKind,
  VideoInitRejectionKind,
  VideoUploadTarget,
} from "./file-uploads.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { EntityType, SystemRoleSlug } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { VideoInitBody } from "src/file/schemas/video-init.schema";
import type { CourseTest } from "test/factory/course.factory";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { UploadFixture } from "test/helpers/upload-fixtures";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const FILE_UPLOAD_TABLES: Parameters<typeof truncateTables>[1] = [
  "resource_entity",
  "resources",
  ...COURSE_ENROLLMENT_TABLES,
];

const TUS_CHUNK_CONTENT_TYPE = "application/offset+octet-stream";

describe("File uploads (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runAsTenant: <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let helpers: ReturnType<typeof createLessonHelpers>;
  const s3ServiceDouble = createS3ServiceDouble();
  const bunnyStreamServiceDouble = createBunnyStreamServiceDouble();

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        provideS3ServiceDouble(s3ServiceDouble),
        provideBunnyStreamServiceDouble(bunnyStreamServiceDouble),
      ],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runAsTenant = e2e.runAsTenant;
    runInTenant = (fn) => runAsTenant(e2e.defaultTenantId, fn);
    helpers = createLessonHelpers({ app, db, runInTenant });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, FILE_UPLOAD_TABLES);
    resetS3ServiceDouble(s3ServiceDouble, {
      body: (await createPngUploadFixture()).body,
      contentType: "image/png",
      etag: STORED_IMAGE_ETAG,
    });
    resetBunnyStreamServiceDouble(bunnyStreamServiceDouble);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, FILE_UPLOAD_TABLES);
  });

  const arrangeCourseLesson = async (
    authorId: UUIDType,
    courseOverrides: Partial<CourseTest> = {},
  ) => {
    const { course, chapters: courseChapters } = await helpers.arrangeCourseWithContent({
      authorId,
      contentShape: [{ lessonTypes: [LESSON_TYPES.CONTENT] }],
      course: courseOverrides,
    });
    const [{ chapter, lessons }] = courseChapters;

    return { course, chapter, lesson: lessons[0] };
  };

  const seedPublishedLesson = async (tenantId: UUIDType) => {
    const author = await createUserFactory(db).create({ tenantId });
    const course = await createCourseFactory(db).create({
      authorId: author.id,
      status: COURSE_STATUSES.PUBLISHED,
    });
    const chapter = await createChapterFactory(db).create({
      courseId: course.id,
      authorId: author.id,
      lessonCount: 1,
    });

    return createLessonFactory(db).create({ chapterId: chapter.id });
  };

  const attachBunnyVideo = async (lessonId: UUIDType) => {
    const videoResource = await createResourceFactory(db).create({
      contentType: MP4_UPLOAD_FIXTURE.contentType,
      reference: `bunny-${faker.string.uuid()}`,
    });
    await createResourceEntityFactory(db).create({
      resourceId: videoResource.id,
      entityId: lessonId,
      entityType: ENTITY_TYPES.LESSON,
    });

    return videoResource;
  };

  const arrangeInOtherTenant = async <T>(seed: (tenantId: UUIDType) => Promise<T>) => {
    const otherTenant = await createTenantFactory(dbAdmin).create();

    return runAsTenant(otherTenant.id, () => seed(otherTenant.id));
  };

  const arrangeLessonInOtherTenant = () => arrangeInOtherTenant(seedPublishedLesson);

  const uploadFile = (actor: SignedInUser, upload: UploadFixture) =>
    request(app.getHttpServer())
      .post("/api/file")
      .set("Cookie", actor.cookies)
      .field("resource", "lesson")
      .attach("file", upload.body, { filename: upload.filename, contentType: upload.contentType });

  const videoInitBody = (lessonId: UUIDType, overrides: Partial<VideoInitBody> = {}) => ({
    filename: MP4_UPLOAD_FIXTURE.filename,
    sizeBytes: MP4_UPLOAD_FIXTURE.body.length,
    mimeType: MP4_UPLOAD_FIXTURE.contentType,
    entityType: ENTITY_TYPES.LESSON,
    entityId: lessonId,
    ...overrides,
  });

  const initVideoUpload = (actor: SignedInUser, body: Partial<VideoInitBody>) =>
    request(app.getHttpServer())
      .post("/api/file/videos/init")
      .set("Cookie", actor.cookies)
      .send(body);

  const startVideoUploadAsAuthor = async () => {
    const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
    const { lesson } = await arrangeCourseLesson(author.user.id);
    const response = await initVideoUpload(author, videoInitBody(lesson.id)).expect(201);

    return { author, upload: response.body };
  };

  const createTusSession = (actor: SignedInUser, uploadId: UUIDType, uploadLength: number) =>
    request(app.getHttpServer())
      .post("/api/file/videos/tus")
      .set("Cookie", actor.cookies)
      .set("Tus-Resumable", TUS_VERSION)
      .set("Upload-Length", String(uploadLength))
      .set("Upload-Metadata", `uploadId ${Buffer.from(uploadId).toString("base64")}`);

  const sendTusChunk = (
    actor: SignedInUser,
    uploadId: UUIDType,
    uploadOffset: number,
    chunk: Buffer,
  ) =>
    request(app.getHttpServer())
      .patch(`/api/file/videos/tus/${uploadId}`)
      .set("Cookie", actor.cookies)
      .set("Tus-Resumable", TUS_VERSION)
      .set("Upload-Offset", String(uploadOffset))
      .set("Content-Type", TUS_CHUNK_CONTENT_TYPE)
      .send(chunk);

  const fetchTusUploadOffset = (actor: SignedInUser, uploadId: UUIDType) =>
    request(app.getHttpServer())
      .head(`/api/file/videos/tus/${uploadId}`)
      .set("Cookie", actor.cookies)
      .set("Tus-Resumable", TUS_VERSION);

  const fetchVideoUploadStatus = async (actor: SignedInUser, uploadId: UUIDType) => {
    const response = await request(app.getHttpServer())
      .get(`/api/file/videos/${uploadId}`)
      .set("Cookie", actor.cookies)
      .expect(200);

    return response.body;
  };

  const sendBunnyWebhook = (body: Record<string, unknown>, headers: Record<string, string>) =>
    request(app.getHttpServer()).post("/api/file/bunny/webhook").set(headers).send(body);

  describe("POST /api/file", () => {
    const buildRejectedUpload = async (kind: GenericUploadRejectionKind): Promise<UploadFixture> =>
      match(kind)
        .with(GENERIC_UPLOAD_REJECTION_KINDS.EMPTY_FILE, async () => ({
          filename: "empty.png",
          contentType: "image/png",
          body: Buffer.alloc(0),
        }))
        .with(GENERIC_UPLOAD_REJECTION_KINDS.UNKNOWN_CONTENT, async () => ({
          filename: "blob.bin",
          contentType: "application/octet-stream",
          body: UNKNOWN_BINARY_CONTENT,
        }))
        .with(GENERIC_UPLOAD_REJECTION_KINDS.MISMATCHED_CONTENT_TYPE, async () => ({
          ...PDF_UPLOAD_FIXTURE,
          filename: "image.png",
          contentType: "image/png",
        }))
        .with(GENERIC_UPLOAD_REJECTION_KINDS.VIDEO_FILE, async () => MP4_UPLOAD_FIXTURE)
        .exhaustive();

    it("stores an uploaded image and returns where to fetch it", async () => {
      const contentCreator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

      const response = await uploadFile(contentCreator, await createPngUploadFixture()).expect(201);

      expect(response.body).toEqual({
        fileKey: expect.any(String),
        fileUrl: expect.any(String),
      });
      expect(s3ServiceDouble.uploadFile).toHaveBeenCalled();
    });

    it("rejects an upload from a user without the file upload permission", async () => {
      const reviewer = await helpers.arrangeSignedInReviewer();

      const response = await uploadFile(reviewer, await createPngUploadFixture()).expect(403);

      expect(response.body.message).toEqual("auth.error.missingPermission");
      expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
    });

    it.each(GENERIC_UPLOAD_REJECTIONS)("rejects $case", async ({ kind, expectedMessage }) => {
      const contentCreator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

      const response = await uploadFile(contentCreator, await buildRejectedUpload(kind)).expect(
        400,
      );

      expect(response.body.message).toEqual(expectedMessage);
      expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/file/videos/init", () => {
    const arrangeVideoUploadTarget = async (
      target: VideoUploadTarget,
    ): Promise<{ actor: SignedInUser; entityType: EntityType; entityId: UUIDType }> => {
      const signInAs = (roleSlug: SystemRoleSlug) => helpers.arrangeSignedInUser(roleSlug);
      const arrangeOtherAuthor = () => helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const lessonTarget = (actor: SignedInUser, lessonId: UUIDType) => ({
        actor,
        entityType: ENTITY_TYPES.LESSON,
        entityId: lessonId,
      });
      const arrangeOtherAuthorsLessonId = async () =>
        (await arrangeCourseLesson((await arrangeOtherAuthor()).id)).lesson.id;
      const arrangeNewsId = (authorId: UUIDType) =>
        runInTenant(async () => (await createNewsFactory(db).create({ authorId })).id);
      const arrangeArticleId = (authorId: UUIDType) =>
        runInTenant(async () => (await createArticleFactory(db).create({ authorId })).id);

      return match(target)
        .with(VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_COURSE_AS_ADMIN, async () =>
          lessonTarget(
            await signInAs(SYSTEM_ROLE_SLUGS.ADMIN),
            await arrangeOtherAuthorsLessonId(),
          ),
        )
        .with(VIDEO_UPLOAD_TARGETS.OWN_COURSE_AS_AUTHOR, async () => {
          const actor = await signInAs(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return lessonTarget(actor, (await arrangeCourseLesson(actor.user.id)).lesson.id);
        })
        .with(VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_COURSE_AS_CONTENT_CREATOR, async () =>
          lessonTarget(
            await signInAs(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
            await arrangeOtherAuthorsLessonId(),
          ),
        )
        .with(VIDEO_UPLOAD_TARGETS.EXPORTED_COURSE_AS_AUTHOR, async () => {
          const actor = await signInAs(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
          const { lesson } = await arrangeCourseLesson(actor.user.id, {
            originType: COURSE_ORIGIN_TYPES.EXPORTED,
          });

          return lessonTarget(actor, lesson.id);
        })
        .with(VIDEO_UPLOAD_TARGETS.COURSE_AS_STUDENT, async () =>
          lessonTarget(
            await signInAs(SYSTEM_ROLE_SLUGS.STUDENT),
            await arrangeOtherAuthorsLessonId(),
          ),
        )
        .with(VIDEO_UPLOAD_TARGETS.UNKNOWN_COURSE, async () =>
          lessonTarget(await signInAs(SYSTEM_ROLE_SLUGS.ADMIN), faker.string.uuid()),
        )
        .with(VIDEO_UPLOAD_TARGETS.OTHER_TENANT_COURSE, async () =>
          lessonTarget(
            await signInAs(SYSTEM_ROLE_SLUGS.ADMIN),
            (await arrangeLessonInOtherTenant()).id,
          ),
        )
        .with(VIDEO_UPLOAD_TARGETS.OWN_NEWS_AS_AUTHOR, async () => {
          const actor = await signInAs(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return {
            actor,
            entityType: ENTITY_TYPES.NEWS,
            entityId: await arrangeNewsId(actor.user.id),
          };
        })
        .with(VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_NEWS_AS_CONTENT_CREATOR, async () => ({
          actor: await signInAs(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
          entityType: ENTITY_TYPES.NEWS,
          entityId: await arrangeNewsId((await arrangeOtherAuthor()).id),
        }))
        .with(VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_ARTICLE_AS_ADMIN, async () => ({
          actor: await signInAs(SYSTEM_ROLE_SLUGS.ADMIN),
          entityType: ENTITY_TYPES.ARTICLES,
          entityId: await arrangeArticleId((await arrangeOtherAuthor()).id),
        }))
        .with(VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_ARTICLE_AS_CONTENT_CREATOR, async () => ({
          actor: await signInAs(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
          entityType: ENTITY_TYPES.ARTICLES,
          entityId: await arrangeArticleId((await arrangeOtherAuthor()).id),
        }))
        .with(VIDEO_UPLOAD_TARGETS.UNKNOWN_ARTICLE, async () => ({
          actor: await signInAs(SYSTEM_ROLE_SLUGS.ADMIN),
          entityType: ENTITY_TYPES.ARTICLES,
          entityId: faker.string.uuid(),
        }))
        .exhaustive();
    };

    const rejectedVideoInitOverrides = (
      kind: VideoInitRejectionKind,
      courseId: UUIDType,
    ): Partial<VideoInitBody> =>
      match(kind)
        .with(VIDEO_INIT_REJECTION_KINDS.NON_VIDEO_MIME_TYPE, () => ({
          filename: PDF_UPLOAD_FIXTURE.filename,
          mimeType: PDF_UPLOAD_FIXTURE.contentType,
        }))
        .with(VIDEO_INIT_REJECTION_KINDS.OVERSIZED_VIDEO, () => ({
          sizeBytes: MAX_VIDEO_FILE_SIZE_BYTES + 1,
        }))
        .with(VIDEO_INIT_REJECTION_KINDS.OVERSIZED_COURSE_TRAILER, () => ({
          entityType: ENTITY_TYPES.COURSE,
          entityId: courseId,
          relationshipType: RESOURCE_RELATIONSHIP_TYPES.TRAILER,
          sizeBytes: MAX_COURSE_TRAILER_VIDEO_SIZE_BYTES + 1,
        }))
        .with(VIDEO_INIT_REJECTION_KINDS.MISSING_TARGET, () => ({ entityId: undefined }))
        .exhaustive();

    it.each(VIDEO_UPLOAD_AUTHORIZATION_CASES)(
      "answers $expectedStatus to a video upload for $target",
      async ({ target, expectedStatus, expectedMessage }) => {
        const { actor, entityType, entityId } = await arrangeVideoUploadTarget(target);

        const response = await initVideoUpload(
          actor,
          videoInitBody(entityId, { entityType }),
        ).expect(expectedStatus);

        match(expectedMessage)
          .with(null, () =>
            expect(response.body).toMatchObject({
              uploadId: expect.any(String),
              provider: VIDEO_PROVIDERS.S3,
              fileKey: expect.stringContaining(actor.user.tenantId),
              resourceId: expect.any(String),
            }),
          )
          .otherwise((message) => expect(response.body.message).toEqual(message));
      },
    );

    it.each(VIDEO_INIT_REJECTIONS)(
      "rejects a video upload when $case",
      async ({ kind, expectedMessage }) => {
        const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
        const { course, lesson } = await arrangeCourseLesson(author.user.id);

        const response = await initVideoUpload(
          author,
          videoInitBody(lesson.id, rejectedVideoInitOverrides(kind, course.id)),
        ).expect(400);

        expect(response.body.message).toEqual(expectedMessage);
        expect(s3ServiceDouble.createMultipartUpload).not.toHaveBeenCalled();
      },
    );
  });

  describe("TUS video uploads to storage", () => {
    const chunkFor = async (kind: TusRejectionKind) =>
      match(kind)
        .with(
          TUS_REJECTION_KINDS.NON_VIDEO_CHUNK,
          async () => (await createPngUploadFixture()).body,
        )
        .with(
          TUS_REJECTION_KINDS.STALE_OFFSET,
          TUS_REJECTION_KINDS.OTHER_UPLOADER,
          TUS_REJECTION_KINDS.UNDERSIZED_INTERMEDIATE_CHUNK,
          TUS_REJECTION_KINDS.CHUNK_BEYOND_DECLARED_LENGTH,
          async () => MP4_UPLOAD_FIXTURE.body,
        )
        .exhaustive();

    const declaredUploadLengthFor = (kind: TusRejectionKind, chunk: Buffer) =>
      match(kind)
        .with(
          TUS_REJECTION_KINDS.UNDERSIZED_INTERMEDIATE_CHUNK,
          () => chunk.length + FINAL_CHUNK_SIZE_BYTES,
        )
        .with(TUS_REJECTION_KINDS.CHUNK_BEYOND_DECLARED_LENGTH, () => chunk.length - 1)
        .with(
          TUS_REJECTION_KINDS.STALE_OFFSET,
          TUS_REJECTION_KINDS.NON_VIDEO_CHUNK,
          TUS_REJECTION_KINDS.OTHER_UPLOADER,
          () => chunk.length,
        )
        .exhaustive();

    const sendRejectedChunk = async ({
      kind,
      author,
      uploadId,
      chunk,
    }: {
      kind: TusRejectionKind;
      author: SignedInUser;
      uploadId: UUIDType;
      chunk: Buffer;
    }) =>
      match(kind)
        .with(TUS_REJECTION_KINDS.STALE_OFFSET, () =>
          sendTusChunk(author, uploadId, chunk.length, chunk),
        )
        .with(
          TUS_REJECTION_KINDS.NON_VIDEO_CHUNK,
          TUS_REJECTION_KINDS.UNDERSIZED_INTERMEDIATE_CHUNK,
          TUS_REJECTION_KINDS.CHUNK_BEYOND_DECLARED_LENGTH,
          () => sendTusChunk(author, uploadId, 0, chunk),
        )
        .with(TUS_REJECTION_KINDS.OTHER_UPLOADER, async () => {
          const otherAuthor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return sendTusChunk(otherAuthor, uploadId, 0, chunk);
        })
        .exhaustive();

    it("uploads a video in one chunk and reports it uploaded", async () => {
      const { author, upload } = await startVideoUploadAsAuthor();
      const videoLength = MP4_UPLOAD_FIXTURE.body.length;

      const sessionResponse = await createTusSession(author, upload.uploadId, videoLength).expect(
        201,
      );
      const chunkResponse = await sendTusChunk(
        author,
        upload.uploadId,
        0,
        MP4_UPLOAD_FIXTURE.body,
      ).expect(204);

      expect(sessionResponse.headers.location).toEqual(`/api/file/videos/tus/${upload.uploadId}`);
      expect(chunkResponse.headers["upload-offset"]).toEqual(String(videoLength));
      expect(s3ServiceDouble.completeMultipartUpload).toHaveBeenCalledWith(
        upload.fileKey,
        upload.multipartUploadId,
        [{ ETag: '"part-1"', PartNumber: 1 }],
      );
      expect(await fetchVideoUploadStatus(author, upload.uploadId)).toMatchObject({
        uploadId: upload.uploadId,
        status: VIDEO_UPLOAD_STATUS.UPLOADED,
        provider: VIDEO_PROVIDERS.S3,
        fileKey: upload.fileKey,
      });
    });

    it("resumes a video upload from the offset it reports and completes it", async () => {
      const { author, upload } = await startVideoUploadAsAuthor();
      const firstChunk = Buffer.concat([
        MP4_UPLOAD_FIXTURE.body,
        Buffer.alloc(MULTIPART_PART_SIZE_BYTES - MP4_UPLOAD_FIXTURE.body.length),
      ]);
      const finalChunk = Buffer.alloc(FINAL_CHUNK_SIZE_BYTES);
      const videoLength = firstChunk.length + finalChunk.length;
      await createTusSession(author, upload.uploadId, videoLength).expect(201);

      await sendTusChunk(author, upload.uploadId, 0, firstChunk).expect(204);
      const offsetResponse = await fetchTusUploadOffset(author, upload.uploadId).expect(200);
      await sendTusChunk(
        author,
        upload.uploadId,
        Number(offsetResponse.headers["upload-offset"]),
        finalChunk,
      ).expect(204);

      expect(offsetResponse.headers).toMatchObject({
        "upload-offset": String(firstChunk.length),
        "upload-length": String(videoLength),
      });
      expect(s3ServiceDouble.completeMultipartUpload).toHaveBeenCalledWith(
        upload.fileKey,
        upload.multipartUploadId,
        [
          { ETag: '"part-1"', PartNumber: 1 },
          { ETag: '"part-2"', PartNumber: 2 },
        ],
      );
      expect(await fetchVideoUploadStatus(author, upload.uploadId)).toMatchObject({
        status: VIDEO_UPLOAD_STATUS.UPLOADED,
      });
    });

    it("rejects a declared upload length above the video size limit", async () => {
      const { author, upload } = await startVideoUploadAsAuthor();

      const response = await createTusSession(
        author,
        upload.uploadId,
        MAX_VIDEO_FILE_SIZE_BYTES + 1,
      ).expect(400);

      expect(response.body.message).toEqual("uploadFile.toast.videoTooLarge");
    });

    it.each(TUS_REJECTIONS)(
      "rejects $case with $expectedStatus",
      async ({ kind, expectedStatus }) => {
        const { author, upload } = await startVideoUploadAsAuthor();
        const chunk = await chunkFor(kind);
        await createTusSession(
          author,
          upload.uploadId,
          declaredUploadLengthFor(kind, chunk),
        ).expect(201);

        const response = await sendRejectedChunk({
          kind,
          author,
          uploadId: upload.uploadId,
          chunk,
        });

        expect(response.status).toEqual(expectedStatus);

        expect(s3ServiceDouble.uploadMultipartPart).not.toHaveBeenCalledWith(
          upload.fileKey,
          expect.anything(),
          expect.anything(),
          expect.anything(),
        );
        expect(await fetchVideoUploadStatus(author, upload.uploadId)).toMatchObject({
          status: VIDEO_UPLOAD_STATUS.QUEUED,
        });
      },
    );
  });

  describe("GET /api/file/thumbnail", () => {
    const fetchThumbnail = (sourceUrl: string, viewer: SignedInUser | null) => {
      const thumbnailRequest = request(app.getHttpServer())
        .get("/api/file/thumbnail")
        .query({ sourceUrl });

      return viewer ? thumbnailRequest.set("Cookie", viewer.cookies) : thumbnailRequest;
    };

    const arrangeLessonVideo = async ({ isFreemium = false } = {}) => {
      const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const { course, chapter, lesson } = await arrangeCourseLesson(author.user.id);

      const resource = await runInTenant(async () => {
        await db.update(chapters).set({ isFreemium }).where(eq(chapters.id, chapter.id));

        return attachBunnyVideo(lesson.id);
      });

      return { author, courseId: course.id, resourceId: resource.id };
    };

    const arrangeThumbnailViewer = async (
      viewer: ThumbnailViewer,
    ): Promise<{ resourceId: UUIDType; viewer: SignedInUser | null }> =>
      match(viewer)
        .with(THUMBNAIL_VIEWERS.ANONYMOUS_VISITOR, async () => ({
          resourceId: (await arrangeLessonVideo()).resourceId,
          viewer: null,
        }))
        .with(THUMBNAIL_VIEWERS.ANONYMOUS_VISITOR_OF_FREEMIUM_CHAPTER, async () => ({
          resourceId: (await arrangeLessonVideo({ isFreemium: true })).resourceId,
          viewer: null,
        }))
        .with(THUMBNAIL_VIEWERS.UNENROLLED_STUDENT, async () => ({
          resourceId: (await arrangeLessonVideo()).resourceId,
          viewer: await helpers.arrangeSignedInStudent(),
        }))
        .with(THUMBNAIL_VIEWERS.ENROLLED_STUDENT, async () => {
          const { courseId, resourceId } = await arrangeLessonVideo();
          const student = await helpers.arrangeSignedInStudent();
          await helpers.arrangeEnrollment(student.user.id, courseId);

          return { resourceId, viewer: student };
        })
        .with(THUMBNAIL_VIEWERS.COURSE_AUTHOR, async () => {
          const { author, resourceId } = await arrangeLessonVideo();

          return { resourceId, viewer: author };
        })
        .with(THUMBNAIL_VIEWERS.ADMIN, async () => ({
          resourceId: (await arrangeLessonVideo()).resourceId,
          viewer: await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN),
        }))
        .exhaustive();

    beforeEach(() => {
      bunnyStreamServiceDouble.getThumbnailUrl.mockResolvedValue(BUNNY_THUMBNAIL_URL);
    });

    it.each(LESSON_THUMBNAIL_ACCESS_CASES)(
      "answers $expectedStatus to $viewer asking for a lesson video thumbnail",
      async ({ viewer, expectedStatus }) => {
        const arranged = await arrangeThumbnailViewer(viewer);

        const response = await fetchThumbnail(arranged.resourceId, arranged.viewer).expect(
          expectedStatus,
        );

        match(expectedStatus)
          .with(200, () => expect(response.body.data).toEqual({ url: BUNNY_THUMBNAIL_URL }))
          .otherwise(() => expect(response.body.data).toBeUndefined());
      },
    );

    it("derives a YouTube thumbnail without calling a video provider", async () => {
      const response = await fetchThumbnail(
        `https://www.youtube.com/watch?v=${YOUTUBE_VIDEO_ID}`,
        null,
      ).expect(200);

      expect(response.body.data).toEqual({
        url: `https://img.youtube.com/vi/${YOUTUBE_VIDEO_ID}/maxresdefault.jpg`,
      });
      expect(bunnyStreamServiceDouble.getThumbnailUrl).not.toHaveBeenCalled();
    });

    it("rejects a video URL from an unsupported provider", async () => {
      const response = await fetchThumbnail(UNSUPPORTED_VIDEO_URL, null).expect(400);

      expect(response.body.message).toEqual("Unsupported video provider");
    });

    it("does not serve the thumbnail of a lesson video of another tenant", async () => {
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const otherTenantResource = await arrangeInOtherTenant(async (tenantId) =>
        attachBunnyVideo((await seedPublishedLesson(tenantId)).id),
      );

      const response = await fetchThumbnail(otherTenantResource.id, admin).expect(400);

      expect(response.body.message).toEqual("common.toast.notFound");
      expect(bunnyStreamServiceDouble.getThumbnailUrl).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/file/bunny/webhook for an upload session", () => {
    const startBunnyVideoUploadAsAuthor = async () => {
      const bunnyVideoId = faker.string.uuid();
      bunnyStreamServiceDouble.isConfigured.mockResolvedValue(true);
      bunnyStreamServiceDouble.createVideo.mockResolvedValue({ guid: bunnyVideoId });
      bunnyStreamServiceDouble.getTusUploadConfig.mockResolvedValue({
        tusEndpoint: BUNNY_TUS_ENDPOINT,
        tusHeaders: {},
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      bunnyStreamServiceDouble.getUrl.mockResolvedValue(BUNNY_PLAYBACK_URL);

      const { author, upload } = await startVideoUploadAsAuthor();

      return { author, uploadId: upload.uploadId, bunnyVideoId };
    };

    const rejectedWebhook = (kind: BunnyWebhookRejectionKind, bunnyVideoId: string) =>
      match(kind)
        .with(BUNNY_WEBHOOK_REJECTION_KINDS.MISSING_SIGNATURE, () => ({
          headers: {},
          body: { VideoGuid: bunnyVideoId, Status: BUNNY_WEBHOOK_VIDEO_STATUSES.FINISHED },
          isSignatureValid: true,
        }))
        .with(BUNNY_WEBHOOK_REJECTION_KINDS.INVALID_SIGNATURE, () => ({
          headers: BUNNY_WEBHOOK_SIGNATURE_HEADERS,
          body: { VideoGuid: bunnyVideoId, Status: BUNNY_WEBHOOK_VIDEO_STATUSES.FINISHED },
          isSignatureValid: false,
        }))
        .with(BUNNY_WEBHOOK_REJECTION_KINDS.MISSING_VIDEO_ID, () => ({
          headers: BUNNY_WEBHOOK_SIGNATURE_HEADERS,
          body: { Status: BUNNY_WEBHOOK_VIDEO_STATUSES.FINISHED },
          isSignatureValid: true,
        }))
        .exhaustive();

    it("starts a Bunny upload when the video library is configured", async () => {
      const { author, uploadId, bunnyVideoId } = await startBunnyVideoUploadAsAuthor();

      expect(await fetchVideoUploadStatus(author, uploadId)).toMatchObject({
        status: VIDEO_UPLOAD_STATUS.QUEUED,
        provider: VIDEO_PROVIDERS.BUNNY,
        bunnyVideoId,
      });
    });

    it.each(BUNNY_UPLOAD_WEBHOOK_CASES)(
      "the $webhook webhook leaves the upload $expectedUploadStatus",
      async ({ bunnyStatus, expectedUploadStatus }) => {
        const { author, uploadId, bunnyVideoId } = await startBunnyVideoUploadAsAuthor();
        bunnyStreamServiceDouble.validateWebhookSignature.mockResolvedValue(true);

        await sendBunnyWebhook(
          { VideoGuid: bunnyVideoId, Status: bunnyStatus },
          BUNNY_WEBHOOK_SIGNATURE_HEADERS,
        ).expect(201);

        expect(await fetchVideoUploadStatus(author, uploadId)).toMatchObject({
          status: expectedUploadStatus,
        });
      },
    );

    it("records the playback URL of a processed upload", async () => {
      const { author, uploadId, bunnyVideoId } = await startBunnyVideoUploadAsAuthor();
      bunnyStreamServiceDouble.validateWebhookSignature.mockResolvedValue(true);

      await sendBunnyWebhook(
        { VideoGuid: bunnyVideoId, Status: BUNNY_WEBHOOK_VIDEO_STATUSES.FINISHED },
        BUNNY_WEBHOOK_SIGNATURE_HEADERS,
      ).expect(201);

      expect(await fetchVideoUploadStatus(author, uploadId)).toMatchObject({
        fileUrl: BUNNY_PLAYBACK_URL,
      });
    });

    it.each(BUNNY_WEBHOOK_REJECTIONS)(
      "rejects a webhook when $case",
      async ({ kind, expectedMessage }) => {
        const { author, uploadId, bunnyVideoId } = await startBunnyVideoUploadAsAuthor();
        const { headers, body, isSignatureValid } = rejectedWebhook(kind, bunnyVideoId);
        bunnyStreamServiceDouble.validateWebhookSignature.mockResolvedValue(isSignatureValid);

        const response = await sendBunnyWebhook(body, headers).expect(400);

        expect(response.body.message).toEqual(expectedMessage);
        expect(await fetchVideoUploadStatus(author, uploadId)).toMatchObject({
          status: VIDEO_UPLOAD_STATUS.QUEUED,
        });
      },
    );
  });
});
