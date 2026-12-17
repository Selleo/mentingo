import {
  ASSESSMENT_GRADING_MODES,
  ASSESSMENT_QUESTION_TYPES,
  LESSON_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { and, asc, eq } from "drizzle-orm";
import request from "supertest";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";
import { setJsonbField } from "src/common/helpers/sqlHelpers";
import { DB } from "src/storage/db/db.providers";
import {
  assessmentQuestionBlankAnswerSets,
  assessmentQuestionBlanks,
  assessmentQuestionChoiceOptions,
  assessmentQuestions,
  chapters,
  courses,
  lessons,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import { createQuizAssessmentFactory } from "../../../test/factory/quiz-assessment.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";

import type { DatabasePg } from "src/common";

jest.mock("src/ai/utils/ai-esm", () => ({ loadAiSdk: async () => ({ jsonSchema: jest.fn() }) }));

describe("Course translation after a malformed middle batch", () => {
  let harness: Awaited<ReturnType<typeof createE2ETest>>;

  beforeAll(async () => {
    harness = await createE2ETest({ useDbProxy: true });
    await harness.app.listen(0, "127.0.0.1");
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await harness?.app.close();
  });

  it("retries only the invalid batch, writes nothing when it stays invalid, and preserves a manual edit", async () => {
    const { app, defaultTenantId, runAsTenant } = harness;
    const db = app.get<DatabasePg>(DB);
    const runInTenant = <T>(work: () => Promise<T>) => runAsTenant(defaultTenantId, work);
    const actors = createCourseEnrollmentHelpers({ app, db, runInTenant });
    await actors.arrangeGlobalSettings();
    const { user, cookies } = await actors.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const { EN, PL } = SUPPORTED_LANGUAGES;
    const translated = (source: string) => source.replace("Source", "Tłumaczenie");
    const { course, chapter, seededLessons } = await runInTenant(async () => {
      const course = await createCourseFactory(db).create({
        authorId: user.id,
        title: "Source course",
        description: "Source overview",
        thumbnailS3Key: null,
        baseLanguage: EN,
        availableLocales: [EN, PL],
      });
      const chapter = await createChapterFactory(db).create({
        courseId: course.id,
        authorId: user.id,
        title: "Source chapter",
      });
      const seededLessons = [];
      for (let number = 1; number <= 4; number++) {
        seededLessons.push(
          await createLessonFactory(db).create({
            chapterId: chapter.id,
            displayOrder: number,
            title: { en: `Source lesson ${number}` },
            description: { en: `<p>Source <strong>AX-${number}</strong> {{name}}</p>` },
          }),
        );
      }
      return { course, chapter, seededLessons };
    });

    const readState = () =>
      runInTenant(async () => ({
        course: (
          await db
            .select({ title: courses.title, description: courses.description })
            .from(courses)
            .where(eq(courses.id, course.id))
        )[0],
        chapter: (
          await db
            .select({ title: chapters.title })
            .from(chapters)
            .where(eq(chapters.id, chapter.id))
        )[0],
        lessons: await db
          .select({ id: lessons.id, title: lessons.title, description: lessons.description })
          .from(lessons)
          .where(eq(lessons.chapterId, chapter.id))
          .orderBy(lessons.displayOrder),
      }));
    const generate = () =>
      request(app.getHttpServer())
        .post(`/api/course/generate-translations/${course.id}`)
        .query({ language: PL })
        .set("Cookie", cookies);

    const batches: string[][] = [];
    let invalidMiddleAttempts = 2;
    jest
      .spyOn(app.get(PromptService), "loadPrompt")
      .mockResolvedValue("Translate from English to Polish.");
    jest
      .spyOn(app.get(AiRuntimeService), "generateTranslations")
      .mockImplementation(async ({ messages }) => {
        const content = String(messages[messages.length - 1].content);
        const items = [
          ...content.matchAll(
            /^ITEM ID: (translation-item-\d+)\n[\s\S]*?^TEXT TO TRANSLATE:\n([^\n]+)/gm,
          ),
        ];
        batches.push(items.map(([, , source]) => source));
        if (invalidMiddleAttempts > 0 && items[0]?.[1] === "translation-item-5") {
          invalidMiddleAttempts -= 1;
          return { translations: [] };
        }
        return {
          translations: items.reverse().map(([, id, source]) => `${id}\n${translated(source)}`),
        };
      });

    const before = await readState();
    await generate()
      .expect(400)
      .expect(({ body }) => expect(JSON.stringify(body)).toContain("mismatchContentLength"));
    const expectOneMiddleRetry = () => {
      expect(batches.map((batch) => batch.length).sort()).toEqual([3, 4, 4, 4]);
      expect(batches.filter((batch) => batch.includes("Source lesson 2"))).toHaveLength(2);
      expect(batches.filter((batch) => batch.includes("Source course"))).toHaveLength(1);
      expect(batches.filter((batch) => batch.includes("Source lesson 4"))).toHaveLength(1);
    };
    expectOneMiddleRetry();
    expect(await readState()).toEqual(before);

    const manual = "Tytuł wpisany przez autora";
    const first = seededLessons[0];
    const runtime = app.get(AiRuntimeService);
    const generateTranslations = jest.mocked(runtime.generateTranslations);
    const generateBatch = generateTranslations.getMockImplementation();
    if (!generateBatch) throw new Error("Expected the scripted translation provider");
    generateTranslations.mockImplementationOnce(async (input, config) => {
      await runInTenant(() =>
        db
          .update(lessons)
          .set({ title: setJsonbField(lessons.title, PL, manual) })
          .where(eq(lessons.id, first.id)),
      );
      return generateBatch(input, config);
    });
    invalidMiddleAttempts = 1;
    batches.length = 0;
    await generate().expect(201);
    expectOneMiddleRetry();
    expect(batches.flat()).toContain(first.title.en);
    const after = await readState();
    expect(after.course.title).toEqual({ en: course.title, pl: translated(course.title) });
    expect(after.course.description).toEqual({
      en: course.description,
      pl: translated(course.description),
    });
    expect(after.chapter.title).toEqual({ en: "Source chapter", pl: "Tłumaczenie chapter" });
    expect(after.lessons).toEqual(
      before.lessons.map((lesson, index) => ({
        id: lesson.id,
        title: { ...lesson.title, pl: index === 0 ? manual : translated(String(lesson.title.en)) },
        description: { ...lesson.description, pl: translated(String(lesson.description?.en)) },
      })),
    );
  });

  it("keeps author-written quiz content and fills only the missing translations", async () => {
    const { app, defaultTenantId, runAsTenant } = harness;
    const db = app.get<DatabasePg>(DB);
    const runInTenant = <T>(work: () => Promise<T>) => runAsTenant(defaultTenantId, work);
    const actors = createCourseEnrollmentHelpers({ app, db, runInTenant });
    await actors.arrangeGlobalSettings();
    const { user, cookies } = await actors.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const { EN, PL } = SUPPORTED_LANGUAGES;

    const { course, questionId, blankId } = await runInTenant(async () => {
      const course = await createCourseFactory(db).create({
        authorId: user.id,
        title: "Source course",
        thumbnailS3Key: null,
        baseLanguage: EN,
        availableLocales: [EN, PL],
      });
      const chapter = await createChapterFactory(db).create({
        courseId: course.id,
        authorId: user.id,
        title: "Source chapter",
      });
      const lesson = await createLessonFactory(db).create({
        chapterId: chapter.id,
        displayOrder: 1,
        type: LESSON_TYPES.QUIZ,
        thresholdScore: 70,
        title: { en: "Source quiz" },
      });
      const { assessment, question, options } = await createQuizAssessmentFactory(db).create({
        lessonId: lesson.id,
        choiceQuestion: {
          title: "Source question",
          options: [
            { label: "Source first option", isCorrect: true },
            { label: "Source second option", isCorrect: false },
          ],
        },
      });
      await Promise.all(
        options.map((option) =>
          db
            .update(assessmentQuestionChoiceOptions)
            .set({ feedback: `Source feedback ${option.displayOrder}` })
            .where(eq(assessmentQuestionChoiceOptions.id, option.id)),
        ),
      );
      const [blankQuestion] = await db
        .insert(assessmentQuestions)
        .values({
          assessmentId: assessment.id,
          questionType: ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_TEXT,
          gradingMode: ASSESSMENT_GRADING_MODES.AUTOMATIC,
          displayOrder: 2,
          title: { en: "Source fill-in question" },
        })
        .returning();
      const [blank] = await db
        .insert(assessmentQuestionBlanks)
        .values({
          questionId: blankQuestion.id,
        })
        .returning();
      await db
        .update(assessmentQuestions)
        .set({ prompt: { en: `Source prompt <blank-answer-${blank.id}>` } })
        .where(eq(assessmentQuestions.id, blankQuestion.id));
      await db.insert(assessmentQuestionBlankAnswerSets).values({
        blankId: blank.id,
        language: EN,
        preferredAnswer: "Source answer",
        acceptedAnswers: ["Source answer"],
      });
      return { course, questionId: question.id, blankId: blank.id };
    });

    jest.spyOn(app.get(PromptService), "loadPrompt").mockResolvedValue("Translate to Polish.");
    let authorSave: Promise<unknown> | undefined;
    jest
      .spyOn(app.get(AiRuntimeService), "generateTranslations")
      .mockImplementation(async ({ messages }) => {
        authorSave ??= runInTenant(async () => {
          await db.insert(assessmentQuestionChoiceOptions).values([
            {
              questionId,
              displayOrder: 1,
              language: PL,
              isCorrect: true,
              label: "Etykieta autora",
            },
            {
              questionId,
              displayOrder: 2,
              language: PL,
              isCorrect: false,
              label: "",
              feedback: "Komentarz autora",
            },
          ]);
          await db.insert(assessmentQuestionBlankAnswerSets).values({
            blankId,
            language: PL,
            preferredAnswer: "",
            acceptedAnswers: ["Dodatkowa odpowiedź autora"],
          });
        });
        await authorSave;
        const content = String(messages.at(-1)?.content);
        return {
          translations: [
            ...content.matchAll(
              /^ITEM ID: (translation-item-\d+)\n[\s\S]*?^TEXT TO TRANSLATE:\n([^\n]+)/gm,
            ),
          ].map(([, id, source]) => `${id}\n${source.replace("Source", "Tłumaczenie")}`),
        };
      });

    await request(await app.getUrl())
      .post(`/api/course/generate-translations/${course.id}`)
      .query({ language: PL })
      .set("Cookie", cookies)
      .expect(201);

    const saved = await runInTenant(() =>
      db
        .select({
          label: assessmentQuestionChoiceOptions.label,
          feedback: assessmentQuestionChoiceOptions.feedback,
          isCorrect: assessmentQuestionChoiceOptions.isCorrect,
        })
        .from(assessmentQuestionChoiceOptions)
        .where(
          and(
            eq(assessmentQuestionChoiceOptions.questionId, questionId),
            eq(assessmentQuestionChoiceOptions.language, PL),
          ),
        )
        .orderBy(asc(assessmentQuestionChoiceOptions.displayOrder)),
    );
    expect(saved).toEqual([
      { label: "Etykieta autora", feedback: "Tłumaczenie feedback 1", isCorrect: true },
      { label: "Tłumaczenie second option", feedback: "Komentarz autora", isCorrect: false },
    ]);
    const [answerSet] = await runInTenant(() =>
      db
        .select({
          preferredAnswer: assessmentQuestionBlankAnswerSets.preferredAnswer,
          acceptedAnswers: assessmentQuestionBlankAnswerSets.acceptedAnswers,
        })
        .from(assessmentQuestionBlankAnswerSets)
        .where(
          and(
            eq(assessmentQuestionBlankAnswerSets.blankId, blankId),
            eq(assessmentQuestionBlankAnswerSets.language, PL),
          ),
        ),
    );
    expect(answerSet).toEqual({
      preferredAnswer: "Tłumaczenie answer",
      acceptedAnswers: ["Tłumaczenie answer", "Dodatkowa odpowiedź autora"],
    });
  });
});
