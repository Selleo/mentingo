import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

import { LESSON_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { load } from "cheerio";
import { asc, eq } from "drizzle-orm";
import request from "supertest";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { OPENAI_MODELS } from "src/ai/utils/ai.type";
import { DB } from "src/storage/db/db.providers";
import { assessmentQuestionChoiceOptions, assessmentQuestions, lessons } from "src/storage/schema";

import { createE2ETest } from "../create-e2e-test";
import { createChapterFactory } from "../factory/chapter.factory";
import { createCourseFactory } from "../factory/course.factory";
import { createLessonFactory } from "../factory/lesson.factory";
import { createQuizAssessmentFactory } from "../factory/quiz-assessment.factory";
import { createCourseEnrollmentHelpers } from "../helpers/course-enrollment";

import { longCourseTranslationV1 } from "./fixtures/long-course-translation.v1";

import type { DatabasePg } from "src/common";
import type { CommonShowBetaCourse } from "src/courses/schemas/showCourseCommon.schema";

const live = process.env.RUN_LIVE_COURSE_TRANSLATION === "1";

function assertDisposableDatabase() {
  const database = new URL(process.env.DATABASE_TEST_URL ?? "");
  if (
    !["127.0.0.1", "localhost"].includes(database.hostname) ||
    database.pathname !== "/guidebook_test"
  ) {
    throw new Error("Course translation experiment requires the disposable loopback test database");
  }
}

function inspectLesson(source: (typeof longCourseTranslationV1.lessons)[number], target: string) {
  const original = load(source.html);
  const translated = load(target);
  const sourceParagraphs = original("p")
    .map((_index, node) => original(node).text())
    .get();
  const targetParagraphs = translated("p")
    .map((_index, node) => translated(node).text())
    .get();
  const targetSections = translated("h2")
    .map((_index, node) => translated(node).attr("data-section"))
    .get();
  return {
    localized: Boolean(translated("body").text().trim()) && target !== source.html,
    allSections: JSON.stringify(targetSections) === JSON.stringify(source.sectionIds),
    allParagraphs:
      targetParagraphs.length === sourceParagraphs.length &&
      targetParagraphs.every(
        (paragraph, index) => Boolean(paragraph.trim()) && paragraph !== sourceParagraphs[index],
      ),
    placeholder: translated("body").text().includes("{{firstName}}"),
    link: translated("a").attr("href") === original("a").attr("href"),
    table: translated("table tr").length === original("table tr").length,
  };
}

(live ? describe : describe.skip)("Live long-course translation through Core", () => {
  let harness: Awaited<ReturnType<typeof createE2ETest>>;

  beforeAll(async () => {
    assertDisposableDatabase();
    harness = await createE2ETest({ useDbProxy: true });
  }, 120_000);

  afterAll(async () => {
    jest.restoreAllMocks();
    await harness?.app.close();
  });

  it("translates synthetic rich lessons and a quiz through HTTP and verifies the saved locale", async () => {
    const out = process.env.LIVE_COURSE_TRANSLATION_REPORT;
    if (!out || !isAbsolute(out)) throw new Error("An absolute private report path is required");
    const { app, defaultTenantId, runAsTenant } = harness;
    const db = app.get<DatabasePg>(DB);
    const runInTenant = <T>(work: () => Promise<T>) => runAsTenant(defaultTenantId, work);
    const actors = createCourseEnrollmentHelpers({ app, db, runInTenant });
    await actors.arrangeGlobalSettings();
    const { user, cookies } = await actors.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const { EN, PL } = SUPPORTED_LANGUAGES;
    const seeded = await runInTenant(async () => {
      const course = await createCourseFactory(db).create({
        authorId: user.id,
        title: "Shift handover procedures",
        description: "Practice safe, accurate shift handover decisions.",
        thumbnailS3Key: null,
        baseLanguage: EN,
        availableLocales: [EN, PL],
      });
      const chapter = await createChapterFactory(db).create({
        courseId: course.id,
        authorId: user.id,
        title: "Handing over a shift",
      });
      const content = await Promise.all(
        longCourseTranslationV1.lessons.map(({ title, html }, index) =>
          createLessonFactory(db).create({
            chapterId: chapter.id,
            displayOrder: index + 1,
            title: { en: title },
            description: { en: html },
          }),
        ),
      );
      const quiz = await createLessonFactory(db).create({
        chapterId: chapter.id,
        displayOrder: content.length + 1,
        type: LESSON_TYPES.QUIZ,
        thresholdScore: 70,
        title: { en: "Verify your handover decision" },
      });
      const assessment = await createQuizAssessmentFactory(db).create({
        lessonId: quiz.id,
        choiceQuestion: longCourseTranslationV1.quiz,
      });
      return { course, content, assessment };
    });

    const runtime = app.get(AiRuntimeService);
    const generate = runtime.generateTranslations.bind(runtime);
    const batches: {
      route?: "core" | "luma";
      promptSha256: string;
      inputBytes: number;
      outputBytes?: number;
      errorName?: string;
    }[] = [];
    jest.spyOn(runtime, "generateTranslations").mockImplementation(async (input, callCore) => {
      const system = input.messages.find((entry) => entry.role === "system")?.content;
      const batch: (typeof batches)[number] = {
        promptSha256: createHash("sha256").update(String(system)).digest("hex"),
        inputBytes: Buffer.byteLength(JSON.stringify(input.messages)),
      };
      batches.push(batch);
      try {
        const response = await generate(input, () => {
          batch.route = "core";
          return callCore();
        });
        batch.route ??= "luma";
        batch.outputBytes = Buffer.byteLength(JSON.stringify(response.translations));
        return response;
      } catch (error) {
        batch.errorName = error instanceof Error ? error.name : "UnknownError";
        throw error;
      }
    });

    const deadline = 230_000;
    const started = Date.now();
    let requestError: string | undefined;
    const response = await request(app.getHttpServer())
      .post(`/api/course/generate-translations/${seeded.course.id}`)
      .query({ language: PL })
      .set("Cookie", cookies)
      .timeout({ deadline })
      .catch((error: unknown) => {
        requestError =
          error && typeof error === "object" && "code" in error && typeof error.code === "string"
            ? error.code
            : "TRANSLATION_HTTP_REQUEST_FAILED";
        return undefined;
      });
    const readback = await request(app.getHttpServer())
      .get("/api/course/beta-course-by-id")
      .query({ id: seeded.course.id, language: PL })
      .set("Cookie", cookies);
    const course = (readback.body as { data?: CommonShowBetaCourse }).data;
    const actual = await runInTenant(async () => {
      const translatedLessons = await Promise.all(
        seeded.content.map(
          async ({ id }) =>
            (
              await db
                .select({ description: lessons.description })
                .from(lessons)
                .where(eq(lessons.id, id))
            )[0],
        ),
      );
      const [question] = await db
        .select({ title: assessmentQuestions.title })
        .from(assessmentQuestions)
        .where(eq(assessmentQuestions.id, seeded.assessment.question.id));
      const options = await db
        .select({
          language: assessmentQuestionChoiceOptions.language,
          label: assessmentQuestionChoiceOptions.label,
          isCorrect: assessmentQuestionChoiceOptions.isCorrect,
        })
        .from(assessmentQuestionChoiceOptions)
        .where(eq(assessmentQuestionChoiceOptions.questionId, seeded.assessment.question.id))
        .orderBy(asc(assessmentQuestionChoiceOptions.displayOrder));
      return {
        translatedLessons,
        question,
        targetOptions: options.filter((option) => option.language === PL),
      };
    });
    const appLessons = course?.chapters?.flatMap((chapter) => chapter.lessons ?? []) ?? [];
    const lessonChecks = longCourseTranslationV1.lessons.map((lesson, index) => {
      const saved = actual.translatedLessons[index]?.description?.pl ?? "";
      const visible = appLessons.find((item) => item.id === seeded.content[index].id)?.description;
      return {
        ...inspectLesson(lesson, saved),
        matchesReadback: Boolean(saved) && saved === visible,
      };
    });
    const expectedRoute = process.env.LIVE_COURSE_TRANSLATION_ROUTE === "luma" ? "luma" : "core";
    const checks = {
      translationRequest: response?.status === 201,
      courseReadback: readback.status === 200,
      expectedProviderRoute:
        batches.length > 0 && batches.every((batch) => batch.route === expectedRoute),
      sourcePreserved: actual.translatedLessons.every(
        (lesson, index) => lesson?.description?.en === longCourseTranslationV1.lessons[index].html,
      ),
      quizTitleLocalized:
        Boolean(actual.question?.title?.pl) &&
        actual.question?.title?.pl !== longCourseTranslationV1.quiz.title,
      quizOptionsPreserved:
        actual.targetOptions.length === longCourseTranslationV1.quiz.options.length &&
        actual.targetOptions.every(
          (option, index) =>
            Boolean(option.label.trim()) &&
            option.label !== longCourseTranslationV1.quiz.options[index].label &&
            option.isCorrect === longCourseTranslationV1.quiz.options[index].isCorrect,
        ),
      lessons: lessonChecks.every((lesson) => Object.values(lesson).every(Boolean)),
    };
    await writeFile(
      out,
      JSON.stringify(
        {
          fixture: longCourseTranslationV1.id,
          expectedRoute,
          coreModel: OPENAI_MODELS.TRANSLATION,
          status: response?.status ?? null,
          requestError,
          error:
            response && response.status >= 400
              ? (response.body as { message?: unknown }).message
              : undefined,
          durationMs: Date.now() - started,
          batches,
          checks,
          lessonChecks,
          actual,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    expect(checks).toEqual(Object.fromEntries(Object.keys(checks).map((key) => [key, true])));
  }, 250_000);
});
