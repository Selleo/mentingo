import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";
import { DB } from "src/storage/db/db.providers";
import { chapters, courses, lessons } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";

import type { DatabasePg } from "src/common";

jest.mock("src/ai/utils/ai-esm", () => ({ loadAiSdk: async () => ({ jsonSchema: jest.fn() }) }));

describe("Course translation after a malformed middle batch", () => {
  let harness: Awaited<ReturnType<typeof createE2ETest>>;

  beforeAll(async () => {
    harness = await createE2ETest({ useDbProxy: true });
  });

  afterAll(async () => {
    await harness?.app.close();
  });

  it("writes nothing on failure and translates only still-missing fields on the next request", async () => {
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
    let corruptMiddleBatch = true;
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
        if (corruptMiddleBatch && items[0]?.[1] === "translation-item-5")
          return { translations: [] };
        return {
          translations: items.reverse().map(([, id, source]) => `${id}\n${translated(source)}`),
        };
      });

    const before = await readState();
    await generate()
      .expect(400)
      .expect(({ body }) => expect(JSON.stringify(body)).toContain("mismatchContentLength"));
    expect(batches.map((batch) => batch.length).sort()).toEqual([3, 4, 4]);
    expect(await readState()).toEqual(before);

    const manual = "Tytuł wpisany przez autora";
    const first = seededLessons[0];
    await runInTenant(() =>
      db
        .update(lessons)
        .set({ title: { ...first.title, pl: manual } })
        .where(eq(lessons.id, first.id)),
    );
    corruptMiddleBatch = false;
    batches.length = 0;
    await generate().expect(201);
    expect(batches.map((batch) => batch.length).sort()).toEqual([2, 4, 4]);
    expect(batches.flat()).not.toContain(first.title.en);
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
});
