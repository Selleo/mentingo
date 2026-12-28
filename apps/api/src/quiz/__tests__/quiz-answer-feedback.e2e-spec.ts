import {
  ASSESSMENT_FEEDBACK_MODES,
  ASSESSMENT_QUESTION_TYPES,
  SYSTEM_ROLE_SLUGS,
  type AssessmentFeedbackMode,
  type SupportedLanguages,
} from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { omit } from "lodash";
import request from "supertest";

import { AiService } from "src/ai/services/ai.service";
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
  ANSWERED_QUESTION,
  DELIVERED_ANSWER_SCENARIOS,
  HIDDEN_FEEDBACK_SCENARIOS,
  OPTION_TEXTS,
  QUIZ_LANGUAGES,
  TRANSLATION_PREFIX,
} from "./quiz-answer-feedback.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { AdminQuestionBody } from "src/lesson/lesson.schema";

type QuizFeedbackSettings = {
  feedbackMode: AssessmentFeedbackMode;
  quizFeedbackEnabled: boolean;
};

type DeliveredQuestion = {
  id: UUIDType;
  answerFeedback?: string | null;
  options: Array<{ id: UUIDType; optionText: string | null; feedback?: string | null }>;
};

const PASSWORD = "password123";

const FULL_FEEDBACK: QuizFeedbackSettings = {
  feedbackMode: ASSESSMENT_FEEDBACK_MODES.FULL,
  quizFeedbackEnabled: true,
};

describe("Quiz answer feedback (e2e)", () => {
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

  const buildAnsweredQuestion = () => ({
    type: ASSESSMENT_QUESTION_TYPES.SINGLE_CHOICE,
    title: ANSWERED_QUESTION.title,
    correctFeedback: ANSWERED_QUESTION.correctFeedback,
    incorrectFeedback: ANSWERED_QUESTION.incorrectFeedback,
    options: ANSWERED_QUESTION.options.map((option, index) => ({
      ...option,
      displayOrder: index + 1,
    })),
  });

  const createFeedbackQuiz = async (
    authorId: UUIDType,
    settings: QuizFeedbackSettings,
    question: AdminQuestionBody = buildAnsweredQuestion(),
  ) => {
    const course = await courseFactory.create({
      authorId,
      thumbnailS3Key: null,
      status: "published",
      baseLanguage: QUIZ_LANGUAGES.BASE,
      settings: {
        lessonSequenceEnabled: false,
        quizFeedbackEnabled: settings.quizFeedbackEnabled,
      },
    });
    const chapter = await chapterFactory.create({ courseId: course.id, lessonCount: 1 });

    const lesson = await quizAuthoringService().createQuizLesson({
      chapterId: chapter.id,
      title: "Capitals quiz",
      type: LESSON_TYPES.QUIZ,
      displayOrder: 1,
      thresholdScore: 50,
      attemptsLimit: null,
      quizCooldownInHours: null,
      feedbackMode: settings.feedbackMode,
      questions: [question],
    });

    return { courseId: course.id, lessonId: lesson.id };
  };

  const getAuthoredQuestion = async (
    lessonId: UUIDType,
    language: SupportedLanguages = QUIZ_LANGUAGES.BASE,
  ) => {
    const quiz = await quizAuthoringService().getLegacyQuizLessonForAuthoring(lessonId, language);
    const [question] = quiz?.questions ?? [];

    if (!question) throw new Error(`Lesson ${lessonId} has no quiz question`);

    return question;
  };

  const findQuizLessonId = async (courseId: UUIDType) => {
    const [quizLesson] = await db
      .select({ id: lessons.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(and(eq(chapters.courseId, courseId), eq(lessons.type, LESSON_TYPES.QUIZ)));

    return quizLesson.id;
  };

  const createLearnerQuiz = async (
    settings: QuizFeedbackSettings,
    question?: AdminQuestionBody,
  ) => {
    const admin = await createAdmin();
    const { courseId, lessonId } = await createFeedbackQuiz(admin.id, settings, question);
    const student = await userFactory
      .withCredentials({ password: PASSWORD })
      .withUserSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.STUDENT });

    await studentCourseFactory.create({ studentId: student.id, courseId });

    return { lessonId, cookies: await cookieFor(student, app) };
  };

  const getDeliveredQuestion = async (cookies: string, lessonId: UUIDType) => {
    const response = await request(app.getHttpServer())
      .get(`/api/lesson/${lessonId}`)
      .query({ language: QUIZ_LANGUAGES.BASE })
      .set("Cookie", cookies)
      .expect(200);
    const [question] = response.body.data.quizDetails.questions as DeliveredQuestion[];

    return question;
  };

  const submitPickedOption = async (cookies: string, lessonId: UUIDType, optionText: string) => {
    const question = await getAuthoredQuestion(lessonId);
    const pickedOption = question.options?.find((option) => option.optionText === optionText);

    if (!pickedOption?.id) throw new Error(`Option ${optionText} not found`);

    await request(app.getHttpServer())
      .post("/api/lesson/evaluation-quiz")
      .set("Cookie", cookies)
      .send({
        lessonId,
        language: QUIZ_LANGUAGES.BASE,
        questionsAnswers: [{ questionId: question.id, answers: [{ answerId: pickedOption.id }] }],
      })
      .expect(201);
  };

  const feedbackByOptionText = (
    options: Array<{ optionText: string | null; feedback?: string | null }> = [],
  ) =>
    Object.fromEntries(options.map(({ optionText, feedback }) => [optionText, feedback ?? null]));

  describe("authoring", () => {
    it("stores both question messages and each option's note", async () => {
      const admin = await createAdmin();
      const { lessonId } = await createFeedbackQuiz(admin.id, FULL_FEEDBACK);

      const question = await getAuthoredQuestion(lessonId);

      expect(question).toMatchObject({
        correctFeedback: ANSWERED_QUESTION.correctFeedback,
        incorrectFeedback: ANSWERED_QUESTION.incorrectFeedback,
      });
      expect(feedbackByOptionText(question.options)).toEqual({
        [OPTION_TEXTS.CORRECT]: ANSWERED_QUESTION.options[0].feedback,
        [OPTION_TEXTS.WRONG_WITH_FEEDBACK]: ANSWERED_QUESTION.options[1].feedback,
        [OPTION_TEXTS.WRONG_WITHOUT_FEEDBACK]: null,
      });
    });

    it("keeps the stored feedback when a save leaves it out", async () => {
      const admin = await createAdmin();
      const { lessonId } = await createFeedbackQuiz(admin.id, FULL_FEEDBACK);
      const { correctFeedback, incorrectFeedback, options, ...questionWithoutFeedback } =
        await getAuthoredQuestion(lessonId);

      await quizAuthoringService().updateQuizLesson(lessonId, {
        language: QUIZ_LANGUAGES.BASE,
        questions: [
          {
            ...questionWithoutFeedback,
            title: "Which city is the capital of France today?",
            options: options?.map((option) => omit(option, "feedback")),
          },
        ],
      });

      const savedQuestion = await getAuthoredQuestion(lessonId);

      expect(savedQuestion).toMatchObject({ correctFeedback, incorrectFeedback });
      expect(feedbackByOptionText(savedQuestion.options)).toEqual(feedbackByOptionText(options));
    });

    it("clears the feedback when the editor sends empty fields", async () => {
      const admin = await createAdmin();
      const { lessonId } = await createFeedbackQuiz(admin.id, FULL_FEEDBACK);
      const question = await getAuthoredQuestion(lessonId);

      await quizAuthoringService().updateQuizLesson(lessonId, {
        language: QUIZ_LANGUAGES.BASE,
        questions: [
          {
            ...question,
            correctFeedback: "",
            incorrectFeedback: "",
            options: question.options?.map((option) => ({ ...option, feedback: "" })),
          },
        ],
      });

      const savedQuestion = await getAuthoredQuestion(lessonId);

      expect(savedQuestion).toMatchObject({ correctFeedback: null, incorrectFeedback: null });
      expect(Object.values(feedbackByOptionText(savedQuestion.options))).toEqual([
        null,
        null,
        null,
      ]);
    });
  });

  describe("in the learner view", () => {
    it.each([
      { type: ASSESSMENT_QUESTION_TYPES.TRUE_OR_FALSE, enabled: true },
      { type: ASSESSMENT_QUESTION_TYPES.TRUE_OR_FALSE, enabled: false },
      { type: ASSESSMENT_QUESTION_TYPES.MATCHING, enabled: true },
      { type: ASSESSMENT_QUESTION_TYPES.MATCHING, enabled: false },
    ])(
      "protects the notes for $type when course feedback is $enabled",
      async ({ type, enabled }) => {
        const matching = type === ASSESSMENT_QUESTION_TYPES.MATCHING;
        const { lessonId, cookies } = await createLearnerQuiz(
          { ...FULL_FEEDBACK, quizFeedbackEnabled: enabled },
          {
            title: "Animal sounds",
            type,
            options: [
              {
                optionText: "Dog",
                displayOrder: 1,
                isCorrect: true,
                feedback: "Dogs bark.",
                ...(matching && { matchedWord: "Woof" }),
              },
              {
                optionText: "Cat",
                displayOrder: 2,
                isCorrect: matching,
                feedback: "Cats meow.",
                ...(matching && { matchedWord: "Meow" }),
              },
            ],
          },
        );
        const before = await getDeliveredQuestion(cookies, lessonId);
        expect(feedbackByOptionText(before.options)).toEqual({ Dog: null, Cat: null });
        const values = new Map([
          ["Dog", matching ? "Woof" : "true"],
          ["Cat", matching ? "Meow" : "false"],
        ]);
        await request(app.getHttpServer())
          .post("/api/lesson/evaluation-quiz")
          .set("Cookie", cookies)
          .send({
            lessonId,
            language: QUIZ_LANGUAGES.BASE,
            questionsAnswers: [
              {
                questionId: before.id,
                answers: before.options.map(({ id, optionText }) => ({
                  answerId: id,
                  value: values.get(optionText ?? ""),
                })),
              },
            ],
          })
          .expect(201);
        const after = await getDeliveredQuestion(cookies, lessonId);
        expect(feedbackByOptionText(after.options)).toEqual({
          Dog: enabled ? "Dogs bark." : null,
          Cat: enabled ? "Cats meow." : null,
        });
      },
    );

    it("shows no feedback before the learner submits", async () => {
      const { lessonId, cookies } = await createLearnerQuiz(FULL_FEEDBACK);

      const question = await getDeliveredQuestion(cookies, lessonId);

      expect(question.answerFeedback ?? null).toBeNull();
      expect(question.options.map(({ feedback }) => feedback ?? null)).toEqual([null, null, null]);
    });

    it.each(DELIVERED_ANSWER_SCENARIOS)(
      "shows the $outcome message and only the note of the picked option ($pickedOption)",
      async ({ pickedOption, expectedQuestionFeedback, expectedOptionFeedback }) => {
        const { lessonId, cookies } = await createLearnerQuiz(FULL_FEEDBACK);

        await submitPickedOption(cookies, lessonId, pickedOption);

        const question = await getDeliveredQuestion(cookies, lessonId);
        const optionFeedback = feedbackByOptionText(question.options);

        expect(question.answerFeedback).toBe(expectedQuestionFeedback);
        expect(optionFeedback[pickedOption]).toBe(expectedOptionFeedback);
        expect(
          Object.entries(optionFeedback)
            .filter(([optionText]) => optionText !== pickedOption)
            .map(([, feedback]) => feedback),
        ).toEqual([null, null]);
      },
    );

    it.each(HIDDEN_FEEDBACK_SCENARIOS)(
      "hides answer feedback when $description",
      async ({ feedbackMode, quizFeedbackEnabled }) => {
        const { lessonId, cookies } = await createLearnerQuiz({
          feedbackMode,
          quizFeedbackEnabled,
        });

        await submitPickedOption(cookies, lessonId, OPTION_TEXTS.WRONG_WITH_FEEDBACK);

        const question = await getDeliveredQuestion(cookies, lessonId);

        expect(question.answerFeedback ?? null).toBeNull();
        expect(question.options.map(({ feedback }) => feedback ?? null)).toEqual([
          null,
          null,
          null,
        ]);
      },
    );
  });

  it("translates the question messages and option notes with automatic course translation", async () => {
    const admin = await createAdmin();
    const cookies = await cookieFor(admin, app);
    const { courseId, lessonId } = await createFeedbackQuiz(admin.id, FULL_FEEDBACK);

    await request(app.getHttpServer())
      .post(`/api/course/beta-create-language/${courseId}`)
      .query({ language: QUIZ_LANGUAGES.TRANSLATION })
      .set("Cookie", cookies)
      .expect(201);

    const generateTranslations = jest
      .spyOn(app.get(AiService), "generateMissingTranslations")
      .mockImplementation(async (items) => [
        items.map(({ data }) => `${TRANSLATION_PREFIX}${data.base}`),
      ]);

    try {
      await request(app.getHttpServer())
        .post(`/api/course/generate-translations/${courseId}`)
        .query({ language: QUIZ_LANGUAGES.TRANSLATION })
        .set("Cookie", cookies)
        .expect(201);
    } finally {
      generateTranslations.mockRestore();
    }

    const translatedQuestion = await getAuthoredQuestion(lessonId, QUIZ_LANGUAGES.TRANSLATION);

    expect(translatedQuestion).toMatchObject({
      correctFeedback: `${TRANSLATION_PREFIX}${ANSWERED_QUESTION.correctFeedback}`,
      incorrectFeedback: `${TRANSLATION_PREFIX}${ANSWERED_QUESTION.incorrectFeedback}`,
    });
    expect(feedbackByOptionText(translatedQuestion.options)).toEqual({
      [`${TRANSLATION_PREFIX}${OPTION_TEXTS.CORRECT}`]: `${TRANSLATION_PREFIX}${ANSWERED_QUESTION.options[0].feedback}`,
      [`${TRANSLATION_PREFIX}${OPTION_TEXTS.WRONG_WITH_FEEDBACK}`]: `${TRANSLATION_PREFIX}${ANSWERED_QUESTION.options[1].feedback}`,
      [`${TRANSLATION_PREFIX}${OPTION_TEXTS.WRONG_WITHOUT_FEEDBACK}`]: null,
    });
  });

  it("keeps the answer feedback when the course is duplicated", async () => {
    const admin = await createAdmin();
    const cookies = await cookieFor(admin, app);
    const { courseId, lessonId } = await createFeedbackQuiz(admin.id, FULL_FEEDBACK);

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

    const sourceQuestion = await getAuthoredQuestion(lessonId);
    const copiedQuestion = await getAuthoredQuestion(await findQuizLessonId(copyId));

    expect(copiedQuestion.id).not.toBe(sourceQuestion.id);
    expect(copiedQuestion).toMatchObject({
      correctFeedback: ANSWERED_QUESTION.correctFeedback,
      incorrectFeedback: ANSWERED_QUESTION.incorrectFeedback,
    });
    expect(feedbackByOptionText(copiedQuestion.options)).toEqual(
      feedbackByOptionText(sourceQuestion.options),
    );
  });
});
