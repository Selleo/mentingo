import {
  ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES,
  ASSESSMENT_ORDER_MODES,
  ASSESSMENT_TIMED_ATTEMPT_SUBMIT_GRACE_SECONDS,
  COURSE_LEARNING_STATE_KINDS,
  QUIZ_REVIEW_GRADING_METHODS,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_PERMISSIONS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { CourseVersionForcedSwitchService } from "src/course-versions/course-version-forced-switch.service";
import { FileService } from "src/file/file.service";
import { QuizAttemptExpirationWorker } from "src/lesson/quiz-attempt-expiration.worker";
import { LessonService } from "src/lesson/services/lesson.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  assessmentAttemptQuestionAnswers,
  assessmentAttempts,
  assessmentQuestionChoiceOptions,
  assessmentQuestions,
  assessments,
  lessons,
  studentLessonProgress,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createQuizAssessmentFactory } from "../../../test/factory/quiz-assessment.factory";
import {
  COURSE_VERSION_TABLES,
  createCourseVersionHelpers,
} from "../../../test/helpers/course-versions";
import {
  createCacheManagerMock,
  createFileServiceMock,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  ABANDONED_ATTEMPT_CASES,
  ATTEMPT_COUNT_CASES,
  CONTENT_AND_QUIZ_LESSONS,
  COOLDOWN_CASES,
  QUIZ_COOLDOWN_HOURS,
  QUIZ_TIME_LIMIT_MINUTES,
  RUN_EXITS,
  SHUFFLED_OPTION_COUNT,
} from "./course-version-quiz-progress.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { QuizAnswers } from "test/helpers/lesson";

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

describe("Quiz progress across course versions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createCourseVersionHelpers>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        { provide: FileService, useValue: fileServiceMock },
        { provide: "CACHE_MANAGER", useValue: cacheManagerMock },
        { provide: QuizAttemptExpirationWorker, useValue: {} },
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
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, COURSE_VERSION_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, COURSE_VERSION_TABLES);
  });

  /** A course with a content lesson, which the learner completed, and a single-choice quiz. */
  const arrangeQuizCourse = async (optionCount = 2) => {
    const authored = await helpers.arrangeAuthoredCourse(CONTENT_AND_QUIZ_LESSONS, {
      settings: { ...createCourseFactory(db).build().settings, repetitionEnabled: true },
    });
    const [contentLesson, quizLesson] = authored.lessons;
    const { assessment } = await runInTenant(() =>
      createQuizAssessmentFactory(db).create({
        lessonId: quizLesson.id,
        choiceQuestion: {
          title: "Pick the first option",
          options: Array.from({ length: optionCount }, (_, index) => ({
            label: `Option ${index + 1}`,
            isCorrect: index === 0,
          })),
        },
      }),
    );
    const learner = await helpers.arrangeLearnerWithCompletedLessons(authored.course.id, [
      contentLesson.id,
    ]);

    return { ...authored, quizLesson, assessmentId: assessment.id, learner };
  };

  type QuizCourse = Awaited<ReturnType<typeof arrangeQuizCourse>>;

  const publishNextVersion = async (
    { author, course, quizLesson }: QuizCourse,
    { quizChanged }: { quizChanged: boolean },
  ) => {
    const { draftVersionId } = await match(quizChanged)
      .with(true, () =>
        helpers.arrangeVersionWithChangedLessonPublished(author, course.id, quizLesson.lineageId),
      )
      .with(false, () => helpers.arrangeStructuralVersionPublished(author, course.id))
      .exhaustive();

    return {
      versionId: draftVersionId,
      quizLessonId: (await helpers.findLessonOfVersion(draftVersionId, quizLesson.lineageId)).id,
    };
  };

  const updateQuizLesson = (lessonId: UUIDType, settings: Partial<typeof lessons.$inferInsert>) =>
    runInTenant(() => db.update(lessons).set(settings).where(eq(lessons.id, lessonId)));

  const updateAssessment = (
    assessmentId: UUIDType,
    settings: Partial<typeof assessments.$inferInsert>,
  ) =>
    runInTenant(() => db.update(assessments).set(settings).where(eq(assessments.id, assessmentId)));

  const answersFor = (lessonId: UUIDType, { correct }: { correct: boolean }) =>
    runInTenant(async (): Promise<QuizAnswers> => {
      const [option] = await db
        .select({
          answerId: assessmentQuestionChoiceOptions.id,
          questionId: assessmentQuestionChoiceOptions.questionId,
        })
        .from(assessmentQuestionChoiceOptions)
        .innerJoin(
          assessmentQuestions,
          eq(assessmentQuestions.id, assessmentQuestionChoiceOptions.questionId),
        )
        .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
        .where(
          and(
            eq(assessments.lessonId, lessonId),
            eq(assessmentQuestionChoiceOptions.isCorrect, correct),
          ),
        )
        .limit(1);

      return [{ questionId: option.questionId, answers: [{ answerId: option.answerId }] }];
    });

  const submitQuiz = async (
    learner: SignedInUser,
    lessonId: UUIDType,
    { correct }: { correct: boolean } = { correct: false },
  ) =>
    helpers
      .submitQuizAnswers(learner, lessonId, await answersFor(lessonId, { correct }))
      .expect(201);

  const retakeQuiz = (learner: SignedInUser, lessonId: UUIDType, expectedStatus = 200) =>
    request(app.getHttpServer())
      .delete("/api/lesson/delete-student-quiz-answers")
      .query({ lessonId })
      .set("Cookie", learner.cookies)
      .expect(expectedStatus);

  const startTimedAttempt = async (learner: SignedInUser, lessonId: UUIDType) => {
    const response = await request(app.getHttpServer())
      .post("/api/lesson/quiz-attempt/start")
      .set("Cookie", learner.cookies)
      .send({ lessonId, language: SUPPORTED_LANGUAGES.EN })
      .expect(201);
    const attemptId: UUIDType = response.body.data.attempt.attemptId;

    return attemptId;
  };

  const findAttempts = (learner: SignedInUser) =>
    runInTenant(() =>
      db
        .select({
          id: assessmentAttempts.id,
          attemptNumber: assessmentAttempts.attemptNumber,
          submissionStatus: assessmentAttempts.submissionStatus,
        })
        .from(assessmentAttempts)
        .where(eq(assessmentAttempts.learnerId, learner.user.id))
        .orderBy(asc(assessmentAttempts.startedAt)),
    );

  const attemptNumbersOf = async (learner: SignedInUser) =>
    (await findAttempts(learner)).map(({ attemptNumber }) => attemptNumber);

  const shownOptionIds = async (learner: SignedInUser, lessonId: UUIDType) => {
    const lesson = await helpers.fetchLesson(learner, lessonId);

    return lesson.quizDetails.questions[0].options.map(({ id }: { id: UUIDType }) => id);
  };

  describe("attempts", () => {
    it.each(ATTEMPT_COUNT_CASES)("$title", async ({ quizChanged, expectedAttemptNumbers }) => {
      const quizCourse = await arrangeQuizCourse();
      const { learner, course, quizLesson } = quizCourse;
      await submitQuiz(learner, quizLesson.id);
      const nextVersion = await publishNextVersion(quizCourse, { quizChanged });
      await helpers.switchToNewestVersion(learner, course.id);
      if (!quizChanged) await retakeQuiz(learner, nextVersion.quizLessonId);

      await submitQuiz(learner, nextVersion.quizLessonId);

      const progress = await helpers.findSingleLessonProgress(
        learner.user.id,
        nextVersion.quizLessonId,
      );
      expect(await attemptNumbersOf(learner)).toEqual(expectedAttemptNumbers);
      expect(progress.attempts).toBe(expectedAttemptNumbers[1]);
    });

    it("continues the attempt count of an unchanged timed quiz", async () => {
      const quizCourse = await arrangeQuizCourse();
      const { learner, course, quizLesson, assessmentId } = quizCourse;
      await updateAssessment(assessmentId, { timeLimitMinutes: QUIZ_TIME_LIMIT_MINUTES });
      await startTimedAttempt(learner, quizLesson.id);
      await submitQuiz(learner, quizLesson.id);
      const nextVersion = await publishNextVersion(quizCourse, { quizChanged: false });
      await helpers.switchToNewestVersion(learner, course.id);
      await retakeQuiz(learner, nextVersion.quizLessonId);

      await startTimedAttempt(learner, nextVersion.quizLessonId);

      expect(await attemptNumbersOf(learner)).toEqual([1, 2]);
    });

    it.each(COOLDOWN_CASES)("$title", async ({ hoursSinceLastAttempt, expectedStatus }) => {
      const quizCourse = await arrangeQuizCourse();
      const { learner, course, quizLesson } = quizCourse;
      await updateQuizLesson(quizLesson.id, {
        attemptsLimit: 1,
        quizCooldownInHours: QUIZ_COOLDOWN_HOURS,
      });
      await submitQuiz(learner, quizLesson.id);
      await runInTenant(() =>
        db
          .update(studentLessonProgress)
          .set({ updatedAt: sql`now() - make_interval(hours => ${hoursSinceLastAttempt}::int)` })
          .where(eq(studentLessonProgress.lessonId, quizLesson.id)),
      );
      const nextVersion = await publishNextVersion(quizCourse, { quizChanged: false });
      await helpers.switchToNewestVersion(learner, course.id);

      await retakeQuiz(learner, nextVersion.quizLessonId, expectedStatus);
    });

    it("shows randomized answers in the same order before and after a carried-over attempt", async () => {
      const quizCourse = await arrangeQuizCourse(SHUFFLED_OPTION_COUNT);
      const { learner, course, quizLesson, assessmentId } = quizCourse;
      await updateAssessment(assessmentId, {
        answerOptionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
      });
      await submitQuiz(learner, quizLesson.id);
      const { quizLessonId } = await publishNextVersion(quizCourse, { quizChanged: false });
      await helpers.switchToNewestVersion(learner, course.id);
      await retakeQuiz(learner, quizLessonId);
      const optionIdsWhileAnswering = await shownOptionIds(learner, quizLessonId);

      await submitQuiz(learner, quizLessonId);

      expect(optionIdsWhileAnswering).toHaveLength(SHUFFLED_OPTION_COUNT);
      expect(await shownOptionIds(learner, quizLessonId)).toEqual(optionIdsWhileAnswering);
    });
  });

  describe("quiz awaiting review", () => {
    /** The learner answered the quiz, whose open question a reviewer still has to grade. */
    const arrangeQuizAwaitingReview = async () => {
      const quizCourse = await arrangeQuizCourse();
      const openQuestion = await helpers.arrangeOpenTextQuestion(quizCourse.assessmentId);
      await helpers
        .submitQuizAnswers(quizCourse.learner, quizCourse.quizLesson.id, [
          ...(await answersFor(quizCourse.quizLesson.id, { correct: true })),
          { questionId: openQuestion.id, answers: [{ value: "My answer" }] },
        ])
        .expect(201);

      return { ...quizCourse, openQuestion };
    };

    const gradeOpenAnswer = async (questionId: UUIDType) => {
      const reviewer = await helpers.arrangeSignedInReviewer();
      const [answer] = await runInTenant(() =>
        db
          .select({ id: assessmentAttemptQuestionAnswers.id })
          .from(assessmentAttemptQuestionAnswers)
          .where(eq(assessmentAttemptQuestionAnswers.questionId, questionId)),
      );

      await request(app.getHttpServer())
        .post(`/api/quiz-grading/answers/${answer.id}/grade`)
        .set("Cookie", reviewer.cookies)
        .send({ method: QUIZ_REVIEW_GRADING_METHODS.PASS_FAIL, passed: true })
        .expect(201);
    };

    it("refuses a switch while an unchanged quiz awaits review", async () => {
      const quizCourse = await arrangeQuizAwaitingReview();
      await publishNextVersion(quizCourse, { quizChanged: false });

      const response = await helpers.switchToNewestVersion(
        quizCourse.learner,
        quizCourse.course.id,
        409,
      );

      expect(response.body.message).toBe("courseVersion.errors.quizAwaitingReview");
      expect(
        await helpers.findLearnerRuns(quizCourse.learner.user.id, quizCourse.course.id),
      ).toMatchObject([{ kind: COURSE_LEARNING_STATE_KINDS.CURRENT, closedAt: null }]);
    });

    it("carries the grade over once the quiz has been reviewed", async () => {
      const quizCourse = await arrangeQuizAwaitingReview();
      const nextVersion = await publishNextVersion(quizCourse, { quizChanged: false });
      await gradeOpenAnswer(quizCourse.openQuestion.id);

      await helpers.switchToNewestVersion(quizCourse.learner, quizCourse.course.id);

      expect(
        await helpers.findSingleLessonProgress(
          quizCourse.learner.user.id,
          nextVersion.quizLessonId,
        ),
      ).toMatchObject({ isQuizPassed: true, quizScore: 100, completedAt: expect.any(String) });
    });

    it("lets a learner switch when the quiz awaiting review changed", async () => {
      const quizCourse = await arrangeQuizAwaitingReview();
      const nextVersion = await publishNextVersion(quizCourse, { quizChanged: true });

      const response = await helpers.switchToNewestVersion(
        quizCourse.learner,
        quizCourse.course.id,
      );

      expect(response.body.data.learnerVersion.id).toBe(nextVersion.versionId);
    });

    it("leaves a learner whose unchanged quiz awaits review out of a forced switch", async () => {
      const quizCourse = await arrangeQuizAwaitingReview();
      const nextVersion = await publishNextVersion(quizCourse, { quizChanged: false });
      const administrator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      const failedStudentIds = await runInTenant(() =>
        app.get(CourseVersionForcedSwitchService).switchLearners({
          courseId: quizCourse.course.id,
          courseVersionId: nextVersion.versionId,
          actorId: administrator.user.id,
          studentIds: [quizCourse.learner.user.id],
        }),
      );

      expect(failedStudentIds).toEqual([]);
      expect(
        await helpers.findLearnerRuns(quizCourse.learner.user.id, quizCourse.course.id),
      ).toHaveLength(1);
    });
  });

  describe("abandoned timed attempt", () => {
    const expireAttempt = (attemptId: UUIDType) =>
      runInTenant(() =>
        db
          .update(assessmentAttempts)
          .set({
            expiresAt: sql`now() - make_interval(secs => ${
              ASSESSMENT_TIMED_ATTEMPT_SUBMIT_GRACE_SECONDS + 10
            }::int)`,
          })
          .where(eq(assessmentAttempts.id, attemptId)),
      );

    const finalizeExpiredAttempt = (attemptId: UUIDType, { user }: SignedInUser) => {
      const actor: CurrentUserType = {
        userId: user.id,
        email: user.email,
        tenantId: user.tenantId,
        roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
        permissions: SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.STUDENT],
      };

      return runInTenant(() => app.get(LessonService).finalizeExpiredQuizAttempt(attemptId, actor));
    };

    /** Leaves the run the attempt was started in, the way the case describes. */
    const leaveRun = (
      quizCourse: QuizCourse,
      runExit: (typeof RUN_EXITS)[keyof typeof RUN_EXITS],
    ) =>
      match(runExit)
        .with(RUN_EXITS.SWITCHED_VERSION, async () => {
          await publishNextVersion(quizCourse, { quizChanged: false });
          await helpers.switchToNewestVersion(quizCourse.learner, quizCourse.course.id);
        })
        .with(RUN_EXITS.REPEATED_COURSE, async () => {
          const [currentRun] = await helpers.findLearnerRuns(
            quizCourse.learner.user.id,
            quizCourse.course.id,
          );
          await helpers.repeatCourse(quizCourse.learner, quizCourse.course.id, currentRun.id);
        })
        .exhaustive();

    it.each(ABANDONED_ATTEMPT_CASES)(
      "is cancelled at its deadline when $title",
      async ({ runExit }) => {
        const quizCourse = await arrangeQuizCourse();
        const { learner, quizLesson, assessmentId } = quizCourse;
        await submitQuiz(learner, quizLesson.id, { correct: true });
        await retakeQuiz(learner, quizLesson.id);
        await updateAssessment(assessmentId, { timeLimitMinutes: QUIZ_TIME_LIMIT_MINUTES });
        const attemptId = await startTimedAttempt(learner, quizLesson.id);
        await leaveRun(quizCourse, runExit);
        await expireAttempt(attemptId);

        await finalizeExpiredAttempt(attemptId, learner);

        const attempts = await findAttempts(learner);
        expect(attempts.find(({ id }) => id === attemptId)).toMatchObject({
          submissionStatus: ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES.CANCELLED,
        });
      },
    );
  });
});
