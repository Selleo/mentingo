import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { LESSON_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { load } from "cheerio";
import { asc, eq } from "drizzle-orm";
import request from "supertest";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { TokenService } from "src/ai/services/token.service";
import { OPENAI_MODELS } from "src/ai/utils/ai.type";
import { OutboxDispatcherService } from "src/outbox/outbox-dispatcher.service";
import { DB } from "src/storage/db/db.providers";
import { assessmentQuestionChoiceOptions, assessmentQuestions, lessons } from "src/storage/schema";

import { createE2ETest } from "../create-e2e-test";
import { createChapterFactory } from "../factory/chapter.factory";
import { createCourseFactory } from "../factory/course.factory";
import { createLessonFactory } from "../factory/lesson.factory";
import { createQuizAssessmentFactory } from "../factory/quiz-assessment.factory";
import { createCourseEnrollmentHelpers } from "../helpers/course-enrollment";

import {
  courseTranslationScaleV1,
  longCourseTranslationV1,
} from "./fixtures/long-course-translation.v1";

import type { DatabasePg } from "src/common";
import type { CourseTranslationStatus } from "src/courses/languages/course-translation-job.schema";
import type { CommonShowBetaCourse } from "src/courses/schemas/showCourseCommon.schema";

const live = process.env.RUN_LIVE_COURSE_TRANSLATION === "1";
const scale = process.env.LIVE_COURSE_TRANSLATION_FIXTURE === "scale";
const fixture = scale ? courseTranslationScaleV1 : longCourseTranslationV1;

function providerStatus(error: unknown): number | undefined {
  const inspected = new Set<object>();
  let current = error;
  while (current && typeof current === "object" && !inspected.has(current)) {
    inspected.add(current);
    if ("statusCode" in current && typeof current.statusCode === "number")
      return current.statusCode;
    if ("status" in current && typeof current.status === "number") return current.status;
    current = nextWrappedError(current);
  }
}

function nextWrappedError(error: object): unknown {
  if ("lastError" in error) return error.lastError;
  if ("cause" in error) return error.cause;
  return undefined;
}

function assertDisposableDatabase() {
  const database = new URL(process.env.DATABASE_TEST_URL ?? "");
  if (
    !["127.0.0.1", "localhost"].includes(database.hostname) ||
    !/^\/translation_eval_[a-f0-9]+$/.test(database.pathname)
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
    await harness.app.listen(0, "127.0.0.1");
  }, 120_000);

  afterAll(async () => {
    jest.restoreAllMocks();
    await harness?.app.close();
  });

  it("translates and reads back the full course", translateAndReadBack, scale ? 500_000 : 250_000);

  async function translateAndReadBack() {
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
      const chapters = new Map<string, { id: string; lessons: number }>();
      const content = [];
      for (const lesson of fixture.lessons) {
        const name =
          "chapter" in lesson && typeof lesson.chapter === "string"
            ? lesson.chapter
            : "Handing over a shift";
        let chapter = chapters.get(name);
        if (!chapter) {
          const created = await createChapterFactory(db).create({
            courseId: course.id,
            authorId: user.id,
            title: name,
            displayOrder: chapters.size + 1,
          });
          chapter = { id: created.id, lessons: 0 };
          chapters.set(name, chapter);
        }
        chapter.lessons += 1;
        content.push(
          await createLessonFactory(db).create({
            chapterId: chapter.id,
            displayOrder: chapter.lessons,
            title: { en: lesson.title },
            description: { en: lesson.html },
          }),
        );
      }
      const lastChapter = Array.from(chapters.values()).at(-1);
      if (!lastChapter) throw new Error("Course translation fixture has no chapters");
      const quiz = await createLessonFactory(db).create({
        chapterId: lastChapter.id,
        displayOrder: lastChapter.lessons + 1,
        type: LESSON_TYPES.QUIZ,
        thresholdScore: 70,
        title: { en: "Verify your handover decision" },
      });
      const assessment = await createQuizAssessmentFactory(db).create({
        lessonId: quiz.id,
        choiceQuestion: fixture.quiz,
      });
      return { course, content, quiz, assessment, chapterTitles: [...chapters.keys()] };
    });

    const runtime = app.get(AiRuntimeService);
    const generate = runtime.generateTranslations.bind(runtime);
    const encoder = app.get(TokenService).getEncoder(OPENAI_MODELS.TRANSLATION);
    let activeBatches = 0;
    let peakParallelBatches = 0;
    const batches: {
      route?: "core" | "luma";
      promptSha256: string;
      inputBytes: number;
      estimatedInputTokens: number;
      estimatedOutputTokens?: number;
      durationMs?: number;
      providerStatus?: number;
      outputBytes?: number;
      errorName?: string;
    }[] = [];
    jest.spyOn(runtime, "generateTranslations").mockImplementation(async (input, callCore) => {
      const started = Date.now();
      activeBatches += 1;
      peakParallelBatches = Math.max(peakParallelBatches, activeBatches);
      const system = input.messages.find((entry) => entry.role === "system")?.content;
      const batch: (typeof batches)[number] = {
        promptSha256: createHash("sha256").update(String(system)).digest("hex"),
        inputBytes: Buffer.byteLength(JSON.stringify(input.messages)),
        estimatedInputTokens: encoder.encode(JSON.stringify(input.messages), [], []).length,
      };
      batches.push(batch);
      try {
        const response = await generate(input, () => {
          batch.route = "core";
          return callCore();
        });
        batch.route ??= "luma";
        batch.outputBytes = Buffer.byteLength(JSON.stringify(response.translations));
        batch.estimatedOutputTokens = encoder.encode(
          JSON.stringify(response.translations),
          [],
          [],
        ).length;
        return response;
      } catch (error) {
        batch.errorName = error instanceof Error ? error.name : "UnknownError";
        batch.providerStatus = providerStatus(error);
        throw error;
      } finally {
        batch.durationMs = Date.now() - started;
        activeBatches -= 1;
      }
    });

    const started = Date.now();
    const deadline = started + (scale ? 480_000 : 230_000);
    const jobUrl = `/api/course/${seeded.course.id}/translation-job`;
    const response = await request(app.getHttpServer())
      .post(jobUrl)
      .query({ language: PL })
      .set("Cookie", cookies)
      .expect(201);
    const dispatch = (response.body as { data: CourseTranslationStatus }).data;
    if (!dispatch?.dispatchId) throw new Error("Course translation did not return a job ID");
    // The test app disables scheduled dispatch. Deliver the outbox event to the real worker.
    await app.get(OutboxDispatcherService).dispatchPendingEvents();
    let job: CourseTranslationStatus = dispatch;
    while (Date.now() < deadline) {
      const { body } = await request(app.getHttpServer())
        .get(jobUrl)
        .query({ language: PL })
        .set("Cookie", cookies)
        .expect(200);
      job = (body as { data: CourseTranslationStatus }).data;
      if (job?.dispatchId !== dispatch.dispatchId)
        throw new Error("Course translation job ID changed during polling");
      if (job.status === "completed" || job.status === "failed") break;
      await delay(500);
    }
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
                .select({ title: lessons.title, description: lessons.description })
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
    const lessonChecks = fixture.lessons.map((lesson, index) => {
      const saved = actual.translatedLessons[index]?.description?.pl ?? "";
      const savedTitle = actual.translatedLessons[index]?.title.pl;
      const visible = appLessons.find((item) => item.id === seeded.content[index].id);
      return {
        ...inspectLesson(lesson, saved),
        localizedTitle: Boolean(savedTitle?.trim()) && savedTitle !== lesson.title,
        matchesReadback:
          Boolean(saved) && saved === visible?.description && savedTitle === visible.title,
      };
    });
    const expectedRoute = process.env.LIVE_COURSE_TRANSLATION_ROUTE === "luma" ? "luma" : "core";
    const checks = {
      jobCompleted: job?.status === "completed",
      allFieldsCompleted: Boolean(job?.totalFields) && job?.completedFields === job?.totalFields,
      courseReadback: readback.status === 200,
      courseAndChaptersLocalized:
        Boolean(course?.title?.trim()) &&
        course?.title !== "Shift handover procedures" &&
        course?.chapters?.length === seeded.chapterTitles.length &&
        course.chapters.every(
          ({ title }, index) => Boolean(title.trim()) && title !== seeded.chapterTitles[index],
        ),
      expectedProviderRoute:
        batches.length > 0 && batches.every((batch) => batch.route === expectedRoute),
      sourcePreserved: actual.translatedLessons.every(
        (lesson, index) =>
          lesson?.title.en === fixture.lessons[index].title &&
          lesson.description?.en === fixture.lessons[index].html,
      ),
      quizLessonLocalized: appLessons.some(
        ({ id, title }) =>
          id === seeded.quiz.id &&
          Boolean(title?.trim()) &&
          title !== "Verify your handover decision",
      ),
      quizTitleLocalized:
        Boolean(actual.question?.title?.pl) && actual.question?.title?.pl !== fixture.quiz.title,
      quizOptionsPreserved:
        actual.targetOptions.length === fixture.quiz.options.length &&
        actual.targetOptions.every(
          (option, index) =>
            Boolean(option.label.trim()) &&
            option.label !== fixture.quiz.options[index].label &&
            option.isCorrect === fixture.quiz.options[index].isCorrect,
        ),
      lessons: lessonChecks.every((lesson) => Object.values(lesson).every(Boolean)),
    };
    await writeFile(
      out,
      JSON.stringify(
        {
          fixture: fixture.id,
          chapterCount: seeded.chapterTitles.length,
          lessonCount: seeded.content.length + 1,
          peakParallelBatches,
          completedBatches: batches.filter(({ outputBytes }) => outputBytes !== undefined).length,
          persistedLessonBodies: actual.translatedLessons.filter((item) => item?.description?.pl)
            .length,
          expectedRoute,
          coreModel: OPENAI_MODELS.TRANSLATION,
          job,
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
    // Release native tokenizer resources only when all callbacks finished.
    if (!activeBatches) encoder.free();
    expect(checks).toEqual(Object.fromEntries(Object.keys(checks).map((key) => [key, true])));
  }
});
