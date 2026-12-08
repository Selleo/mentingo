import { setTimeout as delay } from "node:timers/promises";

import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";
import { setJsonbField } from "src/common/helpers/sqlHelpers";
import { OutboxDispatcherService } from "src/outbox/outbox-dispatcher.service";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { DB } from "src/storage/db/db.providers";
import { courses, lessons } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import { CourseTranslationJobService } from "../languages/course-translation-job.service";
import { CourseTranslationWorker } from "../languages/course-translation.worker";

import type { DatabasePg } from "src/common";

jest.mock("src/ai/utils/ai-esm", () => ({ loadAiSdk: async () => ({ jsonSchema: jest.fn() }) }));

async function waitFor<Value>(read: () => Promise<Value>, matches: (value: Value) => boolean) {
  const deadline = Date.now() + 15_000;
  do {
    const value = await read();
    if (matches(value)) return value;
    await delay(50);
  } while (Date.now() < deadline);
  throw new Error("Course translation did not reach the expected state");
}

describe("Resumable course translation", () => {
  let harness: Awaited<ReturnType<typeof createE2ETest>>;

  beforeAll(async () => {
    harness = await createE2ETest({ useDbProxy: true });
    await harness.app.listen(0, "127.0.0.1");
  }, 120_000);

  afterAll(async () => {
    jest.restoreAllMocks();
    await harness?.app.close();
  });

  it("resumes a rate-limited course across a worker restart and preserves a concurrent edit", async () => {
    const { app, defaultTenantId, runAsTenant, tenantRunner } = harness;
    const db = app.get<DatabasePg>(DB);
    const runInTenant = <Value>(work: () => Promise<Value>) => runAsTenant(defaultTenantId, work);
    const actors = createCourseEnrollmentHelpers({ app, db, runInTenant });
    await actors.arrangeGlobalSettings();
    const { user, cookies } = await actors.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const { EN, PL } = SUPPORTED_LANGUAGES;

    const { course, chapter, lesson } = await runInTenant(async () => {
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
      const generatedLessons = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          createLessonFactory(db).create({
            chapterId: chapter.id,
            displayOrder: index,
            title: { en: `Source lesson ${index}` },
            description: { en: `<p>Source description ${index}</p>` },
          }),
        ),
      );
      return { course, chapter, lesson: generatedLessons[0] };
    });
    const translationUrl = `/api/course/${course.id}/translation-job`;
    const status = async () =>
      (
        await request(app.getHttpServer())
          .get(translationUrl)
          .query({ language: PL })
          .set("Cookie", cookies)
          .expect(200)
      ).body.data;
    const start = () =>
      request(app.getHttpServer())
        .post(translationUrl)
        .query({ language: PL })
        .set("Cookie", cookies)
        .expect(201);

    const queueService = app.get(QueueService);
    const queue = queueService.getQueue(QUEUE_NAMES.COURSE_TRANSLATION);
    const attempts: string[][] = [];
    let rateLimited = false;
    jest.spyOn(app.get(PromptService), "loadPrompt").mockResolvedValue("Translate.");
    jest
      .spyOn(app.get(AiRuntimeService), "generateTranslations")
      .mockImplementation(async ({ messages }) => {
        const content = String(messages.at(-1)?.content);
        const items = [
          ...content.matchAll(
            /^ITEM ID: (translation-item-\d+)\n[\s\S]*?^TEXT TO TRANSLATE:\n([^\n]+)/gm,
          ),
        ];
        const fields = items.map(([, , source]) => source);
        attempts.push(fields);
        if (!rateLimited && fields.includes("Source course")) {
          rateLimited = true;
          await waitFor(status, (run) => run.completedFields > 0);
          throw Object.assign(new Error("Simulated provider limit"), {
            statusCode: 429,
            responseHeaders: { "retry-after": "5" },
          });
        }
        return {
          translations: items
            .reverse()
            .map(([, id, source]) => `${id}\n${source.replace("Source", "Tłumaczenie")}`),
        };
      });

    const {
      body: { data: accepted },
    } = await start();
    expect((await start()).body.data.dispatchId).toBe(accepted.dispatchId);
    await app.get(OutboxDispatcherService).dispatchPendingEvents();
    await waitFor(
      () => queue.getJobState(accepted.dispatchId),
      (state) => state === "delayed",
    );
    const interrupted = await status();
    expect(interrupted.completedFields).toBeGreaterThan(0);
    const completedBeforeRestart = attempts
      .filter((batch) => !batch.includes("Source course"))
      .flat();
    const [before] = await runInTenant(() =>
      db.select().from(courses).where(eq(courses.id, course.id)),
    );
    expect(before.title.pl).toBeUndefined();

    await app.get(CourseTranslationWorker).onModuleDestroy();
    await runInTenant(() =>
      db
        .update(lessons)
        .set({
          title: setJsonbField(lessons.title, PL, "Ręcznie wpisany tytuł"),
        })
        .where(eq(lessons.id, lesson.id)),
    );
    const resumedWorker = new CourseTranslationWorker(
      queueService,
      app.get(CourseTranslationJobService),
      tenantRunner,
    );
    try {
      await resumedWorker.onApplicationBootstrap();
      await waitFor(status, (run) => run.status === "completed");
      const published = await runInTenant(() =>
        db.select().from(lessons).where(eq(lessons.chapterId, chapter.id)),
      );
      expect(published).toHaveLength(10);
      expect(published.find(({ id }) => id === lesson.id)?.title.pl).toBe("Ręcznie wpisany tytuł");
      expect(published.every(({ title, description }) => title.pl && description?.pl)).toBe(true);
      for (const field of completedBeforeRestart) {
        expect(attempts.flat().filter((attempted) => attempted === field)).toHaveLength(1);
      }
      expect(attempts.filter((batch) => batch.includes("Source course"))).toHaveLength(2);
    } finally {
      await resumedWorker.onModuleDestroy();
    }
  }, 35_000);
});
