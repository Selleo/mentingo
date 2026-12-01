import { BadRequestException } from "@nestjs/common";
import {
  ASSESSMENT_ORDER_MODES,
  ASSESSMENT_QUESTION_TYPES,
  SYSTEM_ROLE_SLUGS,
  type AssessmentOrderMode,
} from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { sortBy } from "lodash";
import request from "supertest";
import { match } from "ts-pattern";

import { LESSON_TYPES } from "src/lesson/lesson.type";
import { QuizAuthoringService } from "src/quiz/services/quiz-authoring.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { chapters, lessons } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createStudentCourseFactory } from "../../../test/factory/student-course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";
import { waitForOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  DELIVERY_ORDER_SCENARIOS,
  EXPECTED_ORDERS,
  QUIZ_LANGUAGES,
  QUIZ_SIZE,
  TRANSLATED_ORDER_CHANGE_SCENARIOS,
} from "./quiz-delivery-order.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

type QuizOrderSettings = {
  questionOrderMode: AssessmentOrderMode;
  answerOptionOrderMode: AssessmentOrderMode;
  timeLimitMinutes?: number;
};

type QuestionOrder = { id: UUIDType; optionIds: UUIDType[] };

type DeliveredQuestion = {
  id: UUIDType;
  displayOrder: number;
  options: Array<{ id: UUIDType }>;
};

const PASSWORD = "password123";

describe("Quiz question and answer option order (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let userFactory: ReturnType<typeof createUserFactory>;
  let courseFactory: ReturnType<typeof createCourseFactory>;
  let chapterFactory: ReturnType<typeof createChapterFactory>;
  let studentCourseFactory: ReturnType<typeof createStudentCourseFactory>;

  beforeAll(async () => {
    const { app: testApp } = await createE2ETest([
      {
        provide: "CACHE_MANAGER",
        useValue: { get: jest.fn().mockResolvedValue(""), set: jest.fn().mockResolvedValue("") },
      },
    ]);

    app = testApp;
    db = app.get(DB);
    baseDb = app.get(DB_ADMIN);
    userFactory = createUserFactory(db);
    courseFactory = createCourseFactory(db);
    chapterFactory = createChapterFactory(db);
    studentCourseFactory = createStudentCourseFactory(db);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await createSettingsFactory(db).create({ userId: null });
  });

  afterEach(async () => {
    await truncateTables(baseDb, [
      "assessment_attempts",
      "assessment_questions",
      "assessments",
      "student_lesson_progress",
      "student_chapter_progress",
      "student_courses",
      "lessons",
      "chapters",
      "courses",
      "users",
      "categories",
      "settings",
    ]);
  });

  const quizAuthoringService = () => app.get(QuizAuthoringService);

  const createAdmin = () =>
    userFactory
      .withCredentials({ password: PASSWORD })
      .withAdminSettings(db)
      .withAdminRole()
      .create();

  const createEnrolledStudent = async (courseId: UUIDType) => {
    const student = await userFactory
      .withCredentials({ password: PASSWORD })
      .withUserSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.STUDENT });

    await studentCourseFactory.create({ studentId: student.id, courseId });

    return cookieFor(student, app);
  };

  const buildQuestions = () =>
    Array.from({ length: QUIZ_SIZE.QUESTION_COUNT }, (_, questionIndex) => ({
      type: ASSESSMENT_QUESTION_TYPES.SINGLE_CHOICE,
      title: `Question ${questionIndex + 1}`,
      options: Array.from({ length: QUIZ_SIZE.OPTION_COUNT }, (_, optionIndex) => ({
        optionText: `Option ${optionIndex + 1}`,
        isCorrect: optionIndex === 0,
        displayOrder: optionIndex + 1,
      })),
    }));

  const createOrderedQuiz = async (authorId: UUIDType, settings: QuizOrderSettings) => {
    const course = await courseFactory.create({
      authorId,
      thumbnailS3Key: null,
      status: "published",
      baseLanguage: QUIZ_LANGUAGES.BASE,
      settings: { lessonSequenceEnabled: false, quizFeedbackEnabled: true },
    });
    const chapter = await chapterFactory.create({ courseId: course.id, lessonCount: 1 });

    await quizAuthoringService().createQuizLesson({
      chapterId: chapter.id,
      title: "Order quiz",
      type: LESSON_TYPES.QUIZ,
      displayOrder: 1,
      thresholdScore: 50,
      attemptsLimit: null,
      quizCooldownInHours: null,
      ...settings,
      questions: buildQuestions(),
    });

    const [quizLesson] = await db
      .select({ id: lessons.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(and(eq(chapters.courseId, course.id), eq(lessons.type, LESSON_TYPES.QUIZ)));

    return { courseId: course.id, lessonId: quizLesson.id };
  };

  const getAuthoredQuiz = async (lessonId: UUIDType) => {
    const quiz = await quizAuthoringService().getQuizLessonForAuthoring(
      lessonId,
      QUIZ_LANGUAGES.BASE,
    );

    if (!quiz) throw new Error(`Lesson ${lessonId} has no quiz`);

    return quiz;
  };

  const getAuthorOrder = async (lessonId: UUIDType): Promise<QuestionOrder[]> =>
    (await getAuthoredQuiz(lessonId)).questions.map((question) => ({
      id: question.id,
      optionIds: question.options.map(({ id }) => id),
    }));

  const getDeliveredQuestions = async (cookies: string, lessonId: UUIDType) => {
    const response = await request(app.getHttpServer())
      .get(`/api/lesson/${lessonId}`)
      .query({ language: QUIZ_LANGUAGES.BASE })
      .set("Cookie", cookies)
      .expect(200);

    return response.body.data.quizDetails.questions as DeliveredQuestion[];
  };

  const toQuestionOrder = (deliveredQuestions: DeliveredQuestion[]): QuestionOrder[] =>
    deliveredQuestions.map((question) => ({
      id: question.id,
      optionIds: question.options.map(({ id }) => id),
    }));

  const getDeliveredOrder = async (cookies: string, lessonId: UUIDType) =>
    toQuestionOrder(await getDeliveredQuestions(cookies, lessonId));

  const submitCorrectAnswers = async (cookies: string, lessonId: UUIDType) => {
    const quiz = await getAuthoredQuiz(lessonId);
    const questionsAnswers = quiz.questions.map((question) => ({
      questionId: question.id,
      answers: question.options
        .filter(({ isCorrect }) => isCorrect)
        .map(({ id }) => ({ answerId: id })),
    }));

    await request(app.getHttpServer())
      .post("/api/lesson/evaluation-quiz")
      .set("Cookie", cookies)
      .send({ lessonId, language: QUIZ_LANGUAGES.BASE, questionsAnswers })
      .expect(201);
  };

  const startRetake = (cookies: string, lessonId: UUIDType) =>
    request(app.getHttpServer())
      .delete("/api/lesson/delete-student-quiz-answers")
      .query({ lessonId })
      .set("Cookie", cookies)
      .expect(200);

  const questionIdsOf = (order: QuestionOrder[]) => order.map(({ id }) => id);

  const optionIdsByQuestion = (order: QuestionOrder[]) =>
    new Map(order.map(({ id, optionIds }) => [id, optionIds]));

  const expectQuestionOrder = (
    deliveredOrder: QuestionOrder[],
    authorOrder: QuestionOrder[],
    expectedOrder: (typeof EXPECTED_ORDERS)[keyof typeof EXPECTED_ORDERS],
  ) => {
    const deliveredIds = questionIdsOf(deliveredOrder);
    const authorIds = questionIdsOf(authorOrder);

    expect(sortBy(deliveredIds)).toEqual(sortBy(authorIds));
    match(expectedOrder)
      .with(EXPECTED_ORDERS.AUTHOR_ORDER, () => expect(deliveredIds).toEqual(authorIds))
      .with(EXPECTED_ORDERS.SHUFFLED, () => expect(deliveredIds).not.toEqual(authorIds))
      .exhaustive();
  };

  const expectOptionOrder = (
    deliveredOrder: QuestionOrder[],
    authorOrder: QuestionOrder[],
    expectedOrder: (typeof EXPECTED_ORDERS)[keyof typeof EXPECTED_ORDERS],
  ) => {
    const authorOptionIds = optionIdsByQuestion(authorOrder);
    const questionsWithAuthorOptionOrder = deliveredOrder.filter(({ id, optionIds }) => {
      const authoredOptionIds = authorOptionIds.get(id) ?? [];

      expect(sortBy(optionIds)).toEqual(sortBy(authoredOptionIds));

      return optionIds.every((optionId, index) => optionId === authoredOptionIds[index]);
    });

    match(expectedOrder)
      .with(EXPECTED_ORDERS.AUTHOR_ORDER, () =>
        expect(questionsWithAuthorOptionOrder).toHaveLength(deliveredOrder.length),
      )
      .with(EXPECTED_ORDERS.SHUFFLED, () =>
        expect(questionsWithAuthorOptionOrder.length).toBeLessThan(deliveredOrder.length),
      )
      .exhaustive();
  };

  const createLearnerQuiz = async (settings: QuizOrderSettings) => {
    const admin = await createAdmin();
    const { courseId, lessonId } = await createOrderedQuiz(admin.id, settings);
    const cookies = await createEnrolledStudent(courseId);

    return { admin, courseId, lessonId, cookies };
  };

  const shuffleEverything: QuizOrderSettings = {
    questionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
    answerOptionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
  };

  it("stores the author's order for both settings when a quiz is created without them", async () => {
    const admin = await createAdmin();
    const course = await courseFactory.create({ authorId: admin.id, thumbnailS3Key: null });
    const chapter = await chapterFactory.create({ courseId: course.id });

    const lesson = await quizAuthoringService().createQuizLesson({
      chapterId: chapter.id,
      title: "Default order quiz",
      type: LESSON_TYPES.QUIZ,
      thresholdScore: 50,
      attemptsLimit: null,
      quizCooldownInHours: null,
      questions: buildQuestions(),
    });

    const quiz = await getAuthoredQuiz(lesson.id);

    expect(quiz.assessment).toMatchObject({
      questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
    });
  });

  it.each(DELIVERY_ORDER_SCENARIOS)(
    "$description",
    async ({
      questionOrderMode,
      answerOptionOrderMode,
      expectedQuestionOrder,
      expectedOptionOrder,
    }) => {
      const { lessonId, cookies } = await createLearnerQuiz({
        questionOrderMode,
        answerOptionOrderMode,
      });
      const authorOrder = await getAuthorOrder(lessonId);

      const deliveredQuestions = await getDeliveredQuestions(cookies, lessonId);
      const deliveredOrder = toQuestionOrder(deliveredQuestions);

      expect(deliveredQuestions.map(({ displayOrder }) => displayOrder)).toEqual(
        Array.from({ length: QUIZ_SIZE.QUESTION_COUNT }, (_, index) => index + 1),
      );
      expectQuestionOrder(deliveredOrder, authorOrder, expectedQuestionOrder);
      expectOptionOrder(deliveredOrder, authorOrder, expectedOptionOrder);
    },
  );

  it("keeps the same order when the learner reloads the quiz", async () => {
    const { lessonId, cookies } = await createLearnerQuiz(shuffleEverything);

    const firstView = await getDeliveredOrder(cookies, lessonId);
    const reloadedView = await getDeliveredOrder(cookies, lessonId);

    expect(reloadedView).toEqual(firstView);
  });

  it("keeps the order when a timed attempt starts and resumes", async () => {
    const { lessonId, cookies } = await createLearnerQuiz({
      ...shuffleEverything,
      timeLimitMinutes: 30,
    });

    const viewBeforeStart = await getDeliveredOrder(cookies, lessonId);

    await request(app.getHttpServer())
      .post("/api/lesson/quiz-attempt/start")
      .set("Cookie", cookies)
      .send({ lessonId, language: QUIZ_LANGUAGES.BASE })
      .expect(201);

    expect(await getDeliveredOrder(cookies, lessonId)).toEqual(viewBeforeStart);
  });

  it("shows the result in the order the learner answered in", async () => {
    const { lessonId, cookies } = await createLearnerQuiz(shuffleEverything);

    const answeredOrder = await getDeliveredOrder(cookies, lessonId);

    await submitCorrectAnswers(cookies, lessonId);

    expect(await getDeliveredOrder(cookies, lessonId)).toEqual(answeredOrder);
  });

  it("gives a retake a new order", async () => {
    const { lessonId, cookies } = await createLearnerQuiz(shuffleEverything);

    const firstAttemptOrder = await getDeliveredOrder(cookies, lessonId);

    await submitCorrectAnswers(cookies, lessonId);
    await startRetake(cookies, lessonId);

    const retakeOrder = await getDeliveredOrder(cookies, lessonId);

    expect(questionIdsOf(retakeOrder)).not.toEqual(questionIdsOf(firstAttemptOrder));
  });

  it("shows the author's order in the quiz editor", async () => {
    const { lessonId } = await createLearnerQuiz(shuffleEverything);

    const quiz = await getAuthoredQuiz(lessonId);

    expect(quiz.questions.map(({ title }) => title)).toEqual(
      buildQuestions().map(({ title }) => title),
    );
    expect(quiz.assessment).toMatchObject(shuffleEverything);
  });

  describe("in a translation", () => {
    const addTranslation = async (cookies: string, courseId: UUIDType) =>
      request(app.getHttpServer())
        .post(`/api/course/beta-create-language/${courseId}`)
        .query({ language: QUIZ_LANGUAGES.TRANSLATION })
        .set("Cookie", cookies)
        .expect(201);

    it.each(TRANSLATED_ORDER_CHANGE_SCENARIOS)("rejects changing $setting", async ({ setting }) => {
      const admin = await createAdmin();
      const adminCookies = await cookieFor(admin, app);
      const { courseId, lessonId } = await createOrderedQuiz(admin.id, {
        questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
        answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      });

      await addTranslation(adminCookies, courseId);

      await expect(
        quizAuthoringService().updateQuizLesson(lessonId, {
          language: QUIZ_LANGUAGES.TRANSLATION,
          title: "Quiz kolejności",
          [setting]: ASSESSMENT_ORDER_MODES.RANDOM,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        quizAuthoringService().updateQuizLesson(lessonId, {
          language: QUIZ_LANGUAGES.TRANSLATION,
          title: "Quiz kolejności",
          [setting]: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
        }),
      ).resolves.toBeDefined();

      expect((await getAuthoredQuiz(lessonId)).assessment[setting]).toBe(
        ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      );
    });
  });

  it("keeps both settings when the course is duplicated", async () => {
    const admin = await createAdmin();
    const cookies = await cookieFor(admin, app);
    const { courseId } = await createOrderedQuiz(admin.id, shuffleEverything);

    const duplicateResponse = await request(app.getHttpServer())
      .post(`/api/course/${courseId}/duplicate`)
      .set("Cookie", cookies)
      .expect(201);
    const { courseId: copyId, jobId } = duplicateResponse.body.data;

    const job = await waitForOutbox(
      app,
      async () =>
        (
          await request(app.getHttpServer())
            .get(`/api/course/duplication-jobs/${jobId}`)
            .set("Cookie", cookies)
            .expect(200)
        ).body.data as { state: string; failedReason: string | null },
      ({ state }) => state === "completed" || state === "failed",
    );

    expect(job).toMatchObject({ state: "completed", failedReason: null });

    const [copiedLesson] = await db
      .select({ id: lessons.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(and(eq(chapters.courseId, copyId), eq(lessons.type, LESSON_TYPES.QUIZ)));

    expect((await getAuthoredQuiz(copiedLesson.id)).assessment).toMatchObject(shuffleEverything);
  });
});
