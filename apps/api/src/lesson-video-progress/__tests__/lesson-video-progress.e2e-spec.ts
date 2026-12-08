import { faker } from "@faker-js/faker";
import {
  ALLOWED_PDF_FILE_TYPES,
  ALLOWED_VIDEO_FILE_TYPES,
  LESSON_TYPES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  LESSON_MEDIA_NODE_TYPES,
  LESSON_MEDIA_PROGRESS_TABLES,
  createLessonMediaProgressHelpers,
} from "../../../test/helpers/lesson-media-progress";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { truncateTables } from "../../../test/helpers/test-helpers";
import {
  VIDEO_COMPLETION_COVERAGE_THRESHOLD,
  VIDEO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
} from "../lesson-video-progress.constants";

import {
  VIDEO_DURATION_SECONDS,
  VIDEO_PROGRESS_COURSE_AUTHOR_CASES,
  VIDEO_PROGRESS_COURSE_AUTHOR_MODES,
  VIDEO_PROGRESS_REJECTION_KINDS,
  VIDEO_PROGRESS_REJECTIONS,
} from "./lesson-video-progress.scenarios";

import type {
  VideoProgressCourseAuthorMode,
  VideoProgressRejectionKind,
} from "./lesson-video-progress.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { UpsertLessonVideoProgress } from "src/lesson-video-progress/schemas/lesson-video-progress.schema";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { MediaLessonArrangement } from "test/helpers/lesson-media-progress";

const LESSON_VIDEO_PROGRESS_PATH = "/api/lesson-video-progress";

const [VIDEO_CONTENT_TYPE] = ALLOWED_VIDEO_FILE_TYPES;
const [PDF_CONTENT_TYPE] = ALLOWED_PDF_FILE_TYPES;
const THRESHOLD_WATCHED_SECONDS = VIDEO_DURATION_SECONDS * VIDEO_COMPLETION_COVERAGE_THRESHOLD;

type VideoLessonArrangement = Partial<Omit<MediaLessonArrangement, "nodeType">> & {
  videoCompletionTrackingEnabled?: boolean;
};

describe("Lesson video progress (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let mediaProgressHelpers: ReturnType<typeof createLessonMediaProgressHelpers>;
  const s3ServiceDouble = createS3ServiceDouble();

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [provideS3ServiceDouble(s3ServiceDouble)],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    mediaProgressHelpers = createLessonMediaProgressHelpers({
      app,
      db,
      runInTenant: (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, LESSON_MEDIA_PROGRESS_TABLES);

    resetS3ServiceDouble(s3ServiceDouble, {
      body: Buffer.from("video"),
      contentType: VIDEO_CONTENT_TYPE,
      etag: "video-etag",
    });

    await mediaProgressHelpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LESSON_MEDIA_PROGRESS_TABLES);
  });

  const arrangeVideoLesson = ({
    videoCompletionTrackingEnabled = false,
    ...arrangement
  }: VideoLessonArrangement = {}) =>
    mediaProgressHelpers.arrangeMediaLesson({
      nodeType: LESSON_MEDIA_NODE_TYPES.VIDEO,
      resourceContentType: VIDEO_CONTENT_TYPE,
      durationSeconds: VIDEO_DURATION_SECONDS,
      courseSettings: { videoCompletionTrackingEnabled },
      ...arrangement,
    });

  const sendVideoProgress = (
    student: SignedInUser,
    body: UpsertLessonVideoProgress,
    expectedStatus = 201,
  ) =>
    request(app.getHttpServer())
      .post(LESSON_VIDEO_PROGRESS_PATH)
      .set("Cookie", student.cookies)
      .send(body)
      .expect(expectedStatus);

  const videoProgressBody = (
    lessonId: UUIDType,
    resourceEntityId: UUIDType,
    overrides: Partial<UpsertLessonVideoProgress> = {},
  ): UpsertLessonVideoProgress => ({
    lessonId,
    resourceEntityId,
    durationSeconds: VIDEO_DURATION_SECONDS,
    watchedRanges: [[0, 10]],
    activeWatchSecondsDelta: 10,
    language: SUPPORTED_LANGUAGES.EN,
    ...overrides,
  });

  const arrangeRejectedVideoLesson = (kind: VideoProgressRejectionKind) =>
    match(kind)
      .with(VIDEO_PROGRESS_REJECTION_KINDS.NON_VIDEO_RESOURCE, () =>
        arrangeVideoLesson({ resourceContentType: PDF_CONTENT_TYPE }),
      )
      .with(VIDEO_PROGRESS_REJECTION_KINDS.QUIZ_LESSON, () =>
        arrangeVideoLesson({ lessonType: LESSON_TYPES.QUIZ }),
      )
      .with(VIDEO_PROGRESS_REJECTION_KINDS.UNENROLLED_STUDENT, () =>
        arrangeVideoLesson({ enrollStudent: false }),
      )
      .with(
        VIDEO_PROGRESS_REJECTION_KINDS.UNSUPPORTED_BUCKET_SIZE,
        VIDEO_PROGRESS_REJECTION_KINDS.UNKNOWN_RESOURCE,
        () => arrangeVideoLesson(),
      )
      .exhaustive();

  const arrangeCourseAuthorMode = (
    authorMode: VideoProgressCourseAuthorMode,
    authorId: UUIDType,
    courseId: UUIDType,
  ) =>
    match(authorMode)
      .with(VIDEO_PROGRESS_COURSE_AUTHOR_MODES.IN_LEARNING_MODE, () =>
        mediaProgressHelpers.arrangeLearningMode(authorId, courseId),
      )
      .with(VIDEO_PROGRESS_COURSE_AUTHOR_MODES.OUTSIDE_LEARNING_MODE, async () => undefined)
      .exhaustive();

  const rejectedBodyOverrides = (
    kind: VideoProgressRejectionKind,
  ): Partial<UpsertLessonVideoProgress> =>
    match(kind)
      .with(VIDEO_PROGRESS_REJECTION_KINDS.UNSUPPORTED_BUCKET_SIZE, () => ({ bucketSize: 5 }))
      .with(VIDEO_PROGRESS_REJECTION_KINDS.UNKNOWN_RESOURCE, () => ({
        resourceEntityId: faker.string.uuid(),
      }))
      .with(
        VIDEO_PROGRESS_REJECTION_KINDS.NON_VIDEO_RESOURCE,
        VIDEO_PROGRESS_REJECTION_KINDS.QUIZ_LESSON,
        VIDEO_PROGRESS_REJECTION_KINDS.UNENROLLED_STUDENT,
        () => ({}),
      )
      .exhaustive();

  it("records watched coverage below the threshold without completing the lesson", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeVideoLesson({
      videoCompletionTrackingEnabled: true,
    });

    const response = await sendVideoProgress(
      student,
      videoProgressBody(lesson.id, resourceEntityId),
    );

    expect(response.body.data).toMatchObject({
      lessonId: lesson.id,
      resourceEntityId,
      durationSeconds: VIDEO_DURATION_SECONDS,
      watchedRanges: [[0, 10]],
      coveredBucketCount: 10,
      isWatched: false,
      watchedAt: null,
      lessonCompleted: false,
    });
    expect(await mediaProgressHelpers.findLessonCompletedAt(student.user.id, course.id)).toBeNull();
  });

  it("counts overlapping ranges from consecutive flushes once", async () => {
    const { lesson, student, resourceEntityId } = await arrangeVideoLesson();

    await sendVideoProgress(student, videoProgressBody(lesson.id, resourceEntityId));
    const response = await sendVideoProgress(
      student,
      videoProgressBody(lesson.id, resourceEntityId, {
        watchedRanges: [[5, 12]],
        activeWatchSecondsDelta: 2,
      }),
    );

    expect(response.body.data).toMatchObject({
      watchedRanges: [[0, 12]],
      coveredBucketCount: 12,
    });
  });

  it("clamps coverage to the stored video duration when the client reports a longer one", async () => {
    const { lesson, student, resourceEntityId } = await arrangeVideoLesson();

    const response = await sendVideoProgress(
      student,
      videoProgressBody(lesson.id, resourceEntityId, {
        durationSeconds: 500,
        watchedRanges: [[0, 40]],
        activeWatchSecondsDelta: VIDEO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
      }),
    );

    expect(response.body.data).toMatchObject({
      durationSeconds: VIDEO_DURATION_SECONDS,
      watchedRanges: [[0, VIDEO_DURATION_SECONDS]],
      coveragePercent: 1,
    });
  });

  it("ignores a flush that claims more watching than elapsed time allows", async () => {
    const { lesson, student, resourceEntityId } = await arrangeVideoLesson();

    const response = await sendVideoProgress(
      student,
      videoProgressBody(lesson.id, resourceEntityId, {
        watchedRanges: [[0, 20]],
        activeWatchSecondsDelta: 0,
      }),
    );

    expect(response.body.data).toMatchObject({
      watchedRanges: [],
      coveredBucketCount: 0,
      coveragePercent: 0,
    });
  });

  it("marks the video watched and completes the lesson once the threshold is reached", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeVideoLesson({
      videoCompletionTrackingEnabled: true,
    });

    const response = await sendVideoProgress(
      student,
      videoProgressBody(lesson.id, resourceEntityId, {
        watchedRanges: [[0, THRESHOLD_WATCHED_SECONDS]],
        activeWatchSecondsDelta: VIDEO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
      }),
    );

    expect(response.body.data).toMatchObject({
      coveragePercent: VIDEO_COMPLETION_COVERAGE_THRESHOLD,
      isWatched: true,
      watchedAt: expect.any(String),
      lessonCompleted: true,
    });
    expect(
      await mediaProgressHelpers.findLessonCompletedAt(student.user.id, course.id),
    ).not.toBeNull();
  });

  it("stores coverage without completion when video completion tracking is disabled", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeVideoLesson({
      videoCompletionTrackingEnabled: false,
    });

    const response = await sendVideoProgress(
      student,
      videoProgressBody(lesson.id, resourceEntityId, {
        watchedRanges: [[0, VIDEO_DURATION_SECONDS]],
        activeWatchSecondsDelta: VIDEO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
      }),
    );

    expect(response.body.data).toMatchObject({
      coveragePercent: 1,
      isWatched: false,
      lessonCompleted: false,
    });
    expect(await mediaProgressHelpers.findLessonCompletedAt(student.user.id, course.id)).toBeNull();
  });

  it.each(VIDEO_PROGRESS_COURSE_AUTHOR_CASES)(
    "answers $expectedStatus to $authorMode flushing video progress",
    async ({ authorMode, expectedStatus }) => {
      const { course, lesson, courseAuthor, resourceEntityId } = await arrangeVideoLesson({
        enrollStudent: false,
      });
      await arrangeCourseAuthorMode(authorMode, courseAuthor.user.id, course.id);

      await sendVideoProgress(
        courseAuthor,
        videoProgressBody(lesson.id, resourceEntityId),
        expectedStatus,
      );
    },
  );

  it("keeps each student's watched coverage separate", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeVideoLesson();
    const classmate = await mediaProgressHelpers.arrangeSignedInStudent();
    await mediaProgressHelpers.arrangeEnrollment(classmate.user.id, course.id);

    await sendVideoProgress(student, videoProgressBody(lesson.id, resourceEntityId));
    const response = await sendVideoProgress(
      classmate,
      videoProgressBody(lesson.id, resourceEntityId, { watchedRanges: [[20, 25]] }),
    );

    expect(response.body.data).toMatchObject({
      watchedRanges: [[20, 25]],
      coveredBucketCount: 5,
    });
  });

  it.each(VIDEO_PROGRESS_REJECTIONS)(
    "rejects the flush with $expectedStatus when $case",
    async ({ kind, expectedStatus, expectedMessage }) => {
      const { lesson, student, resourceEntityId } = await arrangeRejectedVideoLesson(kind);

      const response = await sendVideoProgress(
        student,
        videoProgressBody(lesson.id, resourceEntityId, rejectedBodyOverrides(kind)),
        expectedStatus,
      );

      expect(response.body.message).toEqual(expectedMessage);
    },
  );
});
