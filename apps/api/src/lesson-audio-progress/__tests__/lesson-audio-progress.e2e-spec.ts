import { faker } from "@faker-js/faker";
import {
  ALLOWED_AUDIO_FILE_TYPES,
  ALLOWED_PDF_FILE_TYPES,
  ENTITY_TYPES,
  LESSON_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { buildJsonbFieldWithMultipleEntries } from "src/common/helpers/sqlHelpers";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { lessons } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCourseFactory } from "../../../test/factory/course.factory";
import {
  createResourceEntityFactory,
  createResourceFactory,
} from "../../../test/factory/resource.factory";
import {
  COURSE_ENROLLMENT_TABLES,
  createCourseEnrollmentHelpers,
} from "../../../test/helpers/course-enrollment";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { truncateTables } from "../../../test/helpers/test-helpers";
import {
  AUDIO_COMPLETION_COVERAGE_THRESHOLD,
  AUDIO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
} from "../lesson-audio-progress.constants";

import {
  AUDIO_DURATION_SECONDS,
  AUDIO_PROGRESS_REJECTION_KINDS,
  AUDIO_PROGRESS_REJECTIONS,
} from "./lesson-audio-progress.scenarios";

import type { AudioProgressRejectionKind } from "./lesson-audio-progress.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { LessonTypes } from "src/lesson/lesson.type";
import type { UpsertLessonAudioProgress } from "src/lesson-audio-progress/schemas/lesson-audio-progress.schema";
import type { SignedInUser } from "test/helpers/course-enrollment";

const LESSON_AUDIO_PROGRESS_PATH = "/api/lesson-audio-progress";

const LESSON_AUDIO_PROGRESS_TABLES: Parameters<typeof truncateTables>[1] = [
  "lesson_audio_progress",
  "resource_entity",
  "resources",
  ...COURSE_ENROLLMENT_TABLES,
];

type AudioLessonArrangement = {
  audioCompletionTrackingEnabled?: boolean;
  lessonType?: LessonTypes;
  resourceContentType?: string;
  enrollStudent?: boolean;
};

const [AUDIO_CONTENT_TYPE] = ALLOWED_AUDIO_FILE_TYPES;
const [PDF_CONTENT_TYPE] = ALLOWED_PDF_FILE_TYPES;
const THRESHOLD_LISTENED_SECONDS = AUDIO_DURATION_SECONDS * AUDIO_COMPLETION_COVERAGE_THRESHOLD;

const audioNodeHtml = (resourceEntityId: UUIDType) =>
  `<div data-node-type="audio" data-src="/api/lesson/lesson-resource/${resourceEntityId}"></div>`;

describe("Lesson audio progress (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let enrollmentHelpers: ReturnType<typeof createCourseEnrollmentHelpers>;
  const s3ServiceDouble = createS3ServiceDouble();

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [provideS3ServiceDouble(s3ServiceDouble)],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    enrollmentHelpers = createCourseEnrollmentHelpers({ app, db, runInTenant });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, LESSON_AUDIO_PROGRESS_TABLES);

    resetS3ServiceDouble(s3ServiceDouble, {
      body: Buffer.from("audio"),
      contentType: AUDIO_CONTENT_TYPE,
      etag: "audio-etag",
    });

    await enrollmentHelpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LESSON_AUDIO_PROGRESS_TABLES);
  });

  const arrangeAudioLesson = async ({
    audioCompletionTrackingEnabled = false,
    lessonType = LESSON_TYPES.CONTENT,
    resourceContentType = AUDIO_CONTENT_TYPE,
    enrollStudent = true,
  }: AudioLessonArrangement = {}) => {
    const admin = await enrollmentHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const student = await enrollmentHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const resourceEntityId = faker.string.uuid();

    const { course, chapters } = await enrollmentHelpers.arrangeCourseWithContent({
      authorId: admin.user.id,
      contentShape: [{ lessonTypes: [lessonType] }],
      course: {
        settings: {
          ...createCourseFactory(db).build().settings,
          audioCompletionTrackingEnabled,
        },
      },
    });
    const [lesson] = chapters[0].lessons;

    await runInTenant(async () => {
      await db
        .update(lessons)
        .set({
          description: buildJsonbFieldWithMultipleEntries({
            [SUPPORTED_LANGUAGES.EN]: audioNodeHtml(resourceEntityId),
          }),
        })
        .where(eq(lessons.id, lesson.id));

      const resource = await createResourceFactory(db).create({
        contentType: resourceContentType,
        reference: `lesson/${resourceEntityId}.mp3`,
        metadata: { durationSeconds: AUDIO_DURATION_SECONDS },
      });

      await createResourceEntityFactory(db).create({
        id: resourceEntityId,
        resourceId: resource.id,
        entityId: lesson.id,
        entityType: ENTITY_TYPES.LESSON,
      });
    });

    if (enrollStudent) {
      await request(app.getHttpServer())
        .post(`/api/course/${course.id}/enroll-courses`)
        .send({ studentIds: [student.user.id] })
        .set("Cookie", admin.cookies)
        .expect(201);
    }

    return { course, lesson, student, resourceEntityId };
  };

  const sendAudioProgress = (
    student: SignedInUser,
    body: UpsertLessonAudioProgress,
    expectedStatus = 201,
  ) =>
    request(app.getHttpServer())
      .post(LESSON_AUDIO_PROGRESS_PATH)
      .set("Cookie", student.cookies)
      .send(body)
      .expect(expectedStatus);

  const audioProgressBody = (
    lessonId: UUIDType,
    resourceEntityId: UUIDType,
    overrides: Partial<UpsertLessonAudioProgress> = {},
  ): UpsertLessonAudioProgress => ({
    lessonId,
    resourceEntityId,
    durationSeconds: AUDIO_DURATION_SECONDS,
    listenedRanges: [[0, 10]],
    activeListenSecondsDelta: 10,
    language: SUPPORTED_LANGUAGES.EN,
    ...overrides,
  });

  const findLessonCompletedAt = async (studentId: UUIDType, courseId: UUIDType) => {
    const { lessonProgress } = await enrollmentHelpers.findStudentCourseProgress(
      studentId,
      courseId,
    );

    return lessonProgress[0]?.completedAt ?? null;
  };

  const arrangeRejectedAudioLesson = (kind: AudioProgressRejectionKind) =>
    match(kind)
      .with(AUDIO_PROGRESS_REJECTION_KINDS.NON_AUDIO_RESOURCE, () =>
        arrangeAudioLesson({ resourceContentType: PDF_CONTENT_TYPE }),
      )
      .with(AUDIO_PROGRESS_REJECTION_KINDS.QUIZ_LESSON, () =>
        arrangeAudioLesson({ lessonType: LESSON_TYPES.QUIZ }),
      )
      .with(AUDIO_PROGRESS_REJECTION_KINDS.UNENROLLED_STUDENT, () =>
        arrangeAudioLesson({ enrollStudent: false }),
      )
      .with(
        AUDIO_PROGRESS_REJECTION_KINDS.UNSUPPORTED_BUCKET_SIZE,
        AUDIO_PROGRESS_REJECTION_KINDS.UNKNOWN_RESOURCE,
        () => arrangeAudioLesson(),
      )
      .exhaustive();

  const rejectedBodyOverrides = (
    kind: AudioProgressRejectionKind,
  ): Partial<UpsertLessonAudioProgress> =>
    match(kind)
      .with(AUDIO_PROGRESS_REJECTION_KINDS.UNSUPPORTED_BUCKET_SIZE, () => ({ bucketSize: 5 }))
      .with(AUDIO_PROGRESS_REJECTION_KINDS.UNKNOWN_RESOURCE, () => ({
        resourceEntityId: faker.string.uuid(),
      }))
      .with(
        AUDIO_PROGRESS_REJECTION_KINDS.NON_AUDIO_RESOURCE,
        AUDIO_PROGRESS_REJECTION_KINDS.QUIZ_LESSON,
        AUDIO_PROGRESS_REJECTION_KINDS.UNENROLLED_STUDENT,
        () => ({}),
      )
      .exhaustive();

  it("records listened coverage below the threshold without completing the lesson", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeAudioLesson({
      audioCompletionTrackingEnabled: true,
    });

    const response = await sendAudioProgress(
      student,
      audioProgressBody(lesson.id, resourceEntityId),
    );

    expect(response.body.data).toMatchObject({
      lessonId: lesson.id,
      resourceEntityId,
      durationSeconds: AUDIO_DURATION_SECONDS,
      listenedRanges: [[0, 10]],
      coveredBucketCount: 10,
      isListened: false,
      listenedAt: null,
      lessonCompleted: false,
    });
    expect(await findLessonCompletedAt(student.user.id, course.id)).toBeNull();
  });

  it("counts overlapping ranges from consecutive flushes once", async () => {
    const { lesson, student, resourceEntityId } = await arrangeAudioLesson();

    await sendAudioProgress(student, audioProgressBody(lesson.id, resourceEntityId));
    const response = await sendAudioProgress(
      student,
      audioProgressBody(lesson.id, resourceEntityId, {
        listenedRanges: [[5, 12]],
        activeListenSecondsDelta: 2,
      }),
    );

    expect(response.body.data).toMatchObject({
      listenedRanges: [[0, 12]],
      coveredBucketCount: 12,
    });
  });

  it("clamps coverage to the stored audio duration when the client reports a longer one", async () => {
    const { lesson, student, resourceEntityId } = await arrangeAudioLesson();

    const response = await sendAudioProgress(
      student,
      audioProgressBody(lesson.id, resourceEntityId, {
        durationSeconds: 500,
        listenedRanges: [[0, 40]],
        activeListenSecondsDelta: AUDIO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
      }),
    );

    expect(response.body.data).toMatchObject({
      durationSeconds: AUDIO_DURATION_SECONDS,
      listenedRanges: [[0, AUDIO_DURATION_SECONDS]],
      coveragePercent: 1,
    });
  });

  it("ignores a flush that claims more listening than elapsed time allows", async () => {
    const { lesson, student, resourceEntityId } = await arrangeAudioLesson();

    const response = await sendAudioProgress(
      student,
      audioProgressBody(lesson.id, resourceEntityId, {
        listenedRanges: [[0, 20]],
        activeListenSecondsDelta: 0,
      }),
    );

    expect(response.body.data).toMatchObject({
      listenedRanges: [],
      coveredBucketCount: 0,
      coveragePercent: 0,
    });
  });

  it("marks the audio listened and completes the lesson once the threshold is reached", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeAudioLesson({
      audioCompletionTrackingEnabled: true,
    });

    const response = await sendAudioProgress(
      student,
      audioProgressBody(lesson.id, resourceEntityId, {
        listenedRanges: [[0, THRESHOLD_LISTENED_SECONDS]],
        activeListenSecondsDelta: AUDIO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
      }),
    );

    expect(response.body.data).toMatchObject({
      coveragePercent: AUDIO_COMPLETION_COVERAGE_THRESHOLD,
      isListened: true,
      listenedAt: expect.any(String),
      lessonCompleted: true,
    });
    expect(await findLessonCompletedAt(student.user.id, course.id)).not.toBeNull();
  });

  it("stores coverage without completion when audio completion tracking is disabled", async () => {
    const { course, lesson, student, resourceEntityId } = await arrangeAudioLesson({
      audioCompletionTrackingEnabled: false,
    });

    const response = await sendAudioProgress(
      student,
      audioProgressBody(lesson.id, resourceEntityId, {
        listenedRanges: [[0, AUDIO_DURATION_SECONDS]],
        activeListenSecondsDelta: AUDIO_TRACKING_FIRST_FLUSH_MAX_SECONDS,
      }),
    );

    expect(response.body.data).toMatchObject({
      coveragePercent: 1,
      isListened: false,
      lessonCompleted: false,
    });
    expect(await findLessonCompletedAt(student.user.id, course.id)).toBeNull();
  });

  it.each(AUDIO_PROGRESS_REJECTIONS)(
    "rejects the flush with $expectedStatus when $case",
    async ({ kind, expectedStatus, expectedMessage }) => {
      const { lesson, student, resourceEntityId } = await arrangeRejectedAudioLesson(kind);

      const response = await sendAudioProgress(
        student,
        audioProgressBody(lesson.id, resourceEntityId, rejectedBodyOverrides(kind)),
        expectedStatus,
      );

      expect(response.body.message).toEqual(expectedMessage);
    },
  );
});
