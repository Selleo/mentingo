import { faker } from "@faker-js/faker";
import {
  ALLOWED_AUDIO_FILE_TYPES,
  ALLOWED_PDF_FILE_TYPES,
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
import type { UpsertLessonAudioProgress } from "src/lesson-audio-progress/schemas/lesson-audio-progress.schema";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { MediaLessonArrangement } from "test/helpers/lesson-media-progress";

const LESSON_AUDIO_PROGRESS_PATH = "/api/lesson-audio-progress";

const [AUDIO_CONTENT_TYPE] = ALLOWED_AUDIO_FILE_TYPES;
const [PDF_CONTENT_TYPE] = ALLOWED_PDF_FILE_TYPES;
const THRESHOLD_LISTENED_SECONDS = AUDIO_DURATION_SECONDS * AUDIO_COMPLETION_COVERAGE_THRESHOLD;

type AudioLessonArrangement = Partial<Omit<MediaLessonArrangement, "nodeType">> & {
  audioCompletionTrackingEnabled?: boolean;
};

describe("Lesson audio progress (e2e)", () => {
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
      body: Buffer.from("audio"),
      contentType: AUDIO_CONTENT_TYPE,
      etag: "audio-etag",
    });

    await mediaProgressHelpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LESSON_MEDIA_PROGRESS_TABLES);
  });

  const arrangeAudioLesson = ({
    audioCompletionTrackingEnabled = false,
    ...arrangement
  }: AudioLessonArrangement = {}) =>
    mediaProgressHelpers.arrangeMediaLesson({
      nodeType: LESSON_MEDIA_NODE_TYPES.AUDIO,
      resourceContentType: AUDIO_CONTENT_TYPE,
      durationSeconds: AUDIO_DURATION_SECONDS,
      courseSettings: { audioCompletionTrackingEnabled },
      ...arrangement,
    });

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
    expect(await mediaProgressHelpers.findLessonCompletedAt(student.user.id, course.id)).toBeNull();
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
    expect(
      await mediaProgressHelpers.findLessonCompletedAt(student.user.id, course.id),
    ).not.toBeNull();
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
    expect(await mediaProgressHelpers.findLessonCompletedAt(student.user.id, course.id)).toBeNull();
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
