import { COURSE_LEARNING_STATE_KINDS, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  assessmentQuestions,
  assessments,
  lessonAudioProgress,
  lessonVideoProgress,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createQuizAssessmentFactory } from "../../../test/factory/quiz-assessment.factory";
import {
  COURSE_VERSION_TABLES,
  createCourseVersionHelpers,
} from "../../../test/helpers/course-versions";
import {
  createCacheManagerMock,
  createFileServiceMock,
  requirePresent,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import {
  LESSON_MEDIA_NODE_TYPES,
  LESSON_MEDIA_PROGRESS_TABLES,
  createLessonMediaProgressHelpers,
} from "../../../test/helpers/lesson-media-progress";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  MEDIA_CARRY_OVER_CASES,
  MEDIA_DURATION_SECONDS,
  PLAYED_RANGES,
} from "./course-version-resources.scenarios";
import { QUIZ_AND_CONTENT_LESSONS, THREE_CONTENT_LESSONS } from "./course-versions.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { LessonMediaNodeType } from "test/helpers/lesson-media-progress";

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

const VERSION_RESOURCE_TABLES = [...COURSE_VERSION_TABLES, ...LESSON_MEDIA_PROGRESS_TABLES];

describe("Resources across course versions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createCourseVersionHelpers>;
  let mediaHelpers: ReturnType<typeof createLessonMediaProgressHelpers>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        { provide: FileService, useValue: fileServiceMock },
        { provide: "CACHE_MANAGER", useValue: cacheManagerMock },
      ],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    helpers = createCourseVersionHelpers({
      app,
      db,
      dbAdmin,
      tenantId: e2e.defaultTenantId,
      runInTenant,
    });
    mediaHelpers = createLessonMediaProgressHelpers({ app, db, runInTenant });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, VERSION_RESOURCE_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, VERSION_RESOURCE_TABLES);
  });

  describe("shared resources", () => {
    const fetchResource = (learner: SignedInUser, resourceId: UUIDType, expectedStatus: number) =>
      request(app.getHttpServer())
        .get(`/api/lesson/lesson-resource/${resourceId}`)
        .set("Cookie", learner.cookies)
        .expect(expectedStatus);

    const arrangeCourseWithStartedLearner = async () => {
      const authored = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
      const learner = await helpers.arrangeLearnerWithCompletedLessons(authored.course.id, [
        authored.lessons[0].id,
      ]);

      return { ...authored, learner };
    };

    it("keeps a resource's ID in the next version", async () => {
      const { author, course, lessons } = await arrangeCourseWithStartedLearner();
      const resource = await helpers.arrangeResourceAttachedToLesson(lessons[1].id);

      const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(author, course.id);

      const newLesson = await helpers.findLessonOfVersion(draftVersionId, lessons[1].lineageId);
      expect(await helpers.findLessonResources(newLesson.id)).toEqual([
        { id: resource.id, reference: resource.reference, archived: false },
      ]);
    });

    it("lists a file used by two versions once in the asset library", async () => {
      const { author, course, lessons } = await arrangeCourseWithStartedLearner();
      const resource = await helpers.arrangeResourceAttachedToLesson(lessons[1].id);
      await helpers.arrangeStructuralVersionPublished(author, course.id);
      const administrator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      const response = await request(app.getHttpServer())
        .get("/api/resource-library/assets")
        .query({ language: SUPPORTED_LANGUAGES.EN })
        .set("Cookie", administrator.cookies)
        .expect(200);

      expect(response.body.data).toEqual([expect.objectContaining({ id: resource.id })]);
    });

    it("keeps a shared file open to learners on the older version", async () => {
      const { author, course, lessons, learner } = await arrangeCourseWithStartedLearner();
      const resource = await helpers.arrangeResourceAttachedToLesson(lessons[1].id);
      await helpers.arrangeStructuralVersionPublished(author, course.id);

      await fetchResource(learner, resource.id, 200);
    });

    it("opens a file added in a newer version only after the learner switches to it", async () => {
      const { author, course, learner } = await arrangeCourseWithStartedLearner();
      const { addedLesson } = await helpers.arrangeStructuralVersionPublished(author, course.id);
      const resource = await helpers.arrangeResourceAttachedToLesson(addedLesson.id);

      await fetchResource(learner, resource.id, 403);
      await helpers.switchToNewestVersion(learner, course.id);
      await fetchResource(learner, resource.id, 200);
    });
  });

  it("keeps the lineage of quiz questions in the next version", async () => {
    const { author, course, lessons } =
      await helpers.arrangeAuthoredCourse(QUIZ_AND_CONTENT_LESSONS);
    const [quizLesson, contentLesson] = lessons;
    const { question } = await runInTenant(() =>
      createQuizAssessmentFactory(db).create({ lessonId: quizLesson.id }),
    );
    await helpers.arrangeLearnerWithCompletedLessons(course.id, [contentLesson.id]);

    const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(author, course.id);

    const newLesson = await helpers.findLessonOfVersion(draftVersionId, quizLesson.lineageId);
    const newQuestions = await runInTenant(() =>
      db
        .select({ id: assessmentQuestions.id, lineageId: assessmentQuestions.lineageId })
        .from(assessmentQuestions)
        .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
        .where(eq(assessments.lessonId, newLesson.id)),
    );
    expect(newQuestions).toEqual([{ id: expect.any(String), lineageId: question.lineageId }]);
    expect(newQuestions[0].id).not.toBe(question.id);
  });

  describe("media progress", () => {
    const sendPlayedMedia = (
      learner: SignedInUser,
      nodeType: LessonMediaNodeType,
      media: { lessonId: UUIDType; resourceEntityId: UUIDType },
    ) => {
      const { path, body } = match(nodeType)
        .with(LESSON_MEDIA_NODE_TYPES.VIDEO, () => ({
          path: "/api/lesson-video-progress",
          body: { watchedRanges: PLAYED_RANGES, activeWatchSecondsDelta: 5 },
        }))
        .with(LESSON_MEDIA_NODE_TYPES.AUDIO, () => ({
          path: "/api/lesson-audio-progress",
          body: { listenedRanges: PLAYED_RANGES, activeListenSecondsDelta: 5 },
        }))
        .exhaustive();

      return request(app.getHttpServer())
        .post(path)
        .set("Cookie", learner.cookies)
        .send({ ...media, ...body, durationSeconds: MEDIA_DURATION_SECONDS })
        .expect(201);
    };

    const findPlayedMedia = (
      nodeType: LessonMediaNodeType,
      lessonId: UUIDType,
      runId: UUIDType,
    ) => {
      const progressTable = match(nodeType)
        .with(LESSON_MEDIA_NODE_TYPES.VIDEO, () => lessonVideoProgress)
        .with(LESSON_MEDIA_NODE_TYPES.AUDIO, () => lessonAudioProgress)
        .exhaustive();

      return runInTenant(() =>
        db
          .select({ coveredBucketCount: progressTable.coveredBucketCount })
          .from(progressTable)
          .where(
            and(eq(progressTable.lessonId, lessonId), eq(progressTable.learningStateId, runId)),
          ),
      );
    };

    const findCurrentRun = async (learner: SignedInUser, courseId: UUIDType) => {
      const runs = await helpers.findLearnerRuns(learner.user.id, courseId);

      return requirePresent(
        runs.find(({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.CURRENT),
        "current run",
      );
    };

    it.each(MEDIA_CARRY_OVER_CASES)(
      "carries over how much of an unchanged lesson's $nodeType was played",
      async ({ nodeType, resourceContentType }) => {
        const {
          course,
          lesson,
          courseAuthor,
          student: learner,
          resourceEntityId,
        } = await mediaHelpers.arrangeMediaLesson({
          nodeType,
          resourceContentType,
          durationSeconds: MEDIA_DURATION_SECONDS,
        });
        await helpers.fetchCourseProgress(learner, course.id);
        await sendPlayedMedia(learner, nodeType, { lessonId: lesson.id, resourceEntityId });
        const sourceRun = await findCurrentRun(learner, course.id);
        const playedMedia = await findPlayedMedia(nodeType, lesson.id, sourceRun.id);
        const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(
          courseAuthor,
          course.id,
        );

        await helpers.switchToNewestVersion(learner, course.id);

        const newLesson = await helpers.findLessonOfVersion(draftVersionId, lesson.lineageId);
        const newRun = await findCurrentRun(learner, course.id);
        expect(playedMedia).toEqual([{ coveredBucketCount: expect.any(Number) }]);
        expect(playedMedia[0].coveredBucketCount).toBeGreaterThan(0);
        expect(await findPlayedMedia(nodeType, newLesson.id, newRun.id)).toEqual(playedMedia);
      },
    );
  });
});
