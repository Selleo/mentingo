import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { eq, sql } from "drizzle-orm";

import { createE2ETest } from "../../../../test/create-e2e-test";
import { createArticleFactory } from "../../../../test/factory/article.factory";
import { createChapterFactory } from "../../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../../test/factory/course.factory";
import { createLessonFactory } from "../../../../test/factory/lesson.factory";
import { createNewsFactory } from "../../../../test/factory/news.factory";
import { createResourceFactory } from "../../../../test/factory/resource.factory";
import { createTenantFactory } from "../../../../test/factory/tenant.factory";
import { truncateAllTables } from "../../../../test/helpers/test-helpers";
import { articles, lessons, news, resources } from "../../schema";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

const HOST = "https://academy.example.com";
const YOUTUBE_VIDEO =
  '<div data-node-type="video" data-source-type="external" data-provider="youtube" data-src="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></div>';

const lessonVideoUrl = (resourceId: UUIDType, host = HOST) =>
  `${host}/api/lesson/lesson-resource/${resourceId}`;

describe("internal video source type backfill (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;

  beforeAll(async () => {
    ({ app, db, dbAdmin } = await createE2ETest());
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    await app.close();
  });

  const runBackfill = async () => {
    const migration = await readFile(
      resolve(__dirname, "../../migrations/0289_backfill_internal_video_source_type.sql"),
      "utf8",
    );

    await dbAdmin.transaction(async (transaction) => {
      for (const statement of migration.split("--> statement-breakpoint")) {
        await transaction.execute(sql.raw(statement));
      }
    });
  };

  const arrangeVideo = (reference = "lesson/video.mp4") =>
    createResourceFactory(db).create({ reference, contentType: "video/mp4" });

  const arrangeLesson = async (description: Record<string, string>) => {
    const course = await createCourseFactory(db).create();
    const chapter = await createChapterFactory(db).create({ courseId: course.id });

    return createLessonFactory(db).create({ chapterId: chapter.id, description });
  };

  const findDescription = async (lessonId: UUIDType) => {
    const [lesson] = await db
      .select({ description: lessons.description })
      .from(lessons)
      .where(eq(lessons.id, lessonId));

    return lesson.description;
  };

  it("marks uploaded videos in every language and keeps the surrounding content", async () => {
    const storedVideo = await arrangeVideo();
    const bunnyVideo = await arrangeVideo("bunny-11111111-1111-4111-8111-111111111111");
    const lesson = await arrangeLesson({
      en: `<p>Intro &amp; "quotes"</p><div data-node-type="video" data-src="${lessonVideoUrl(storedVideo.id)}" data-index="0"></div>${YOUTUBE_VIDEO}`,
      pl: `<a data-src="${lessonVideoUrl(bunnyVideo.id, "")}" data-provider="self" data-source-type="external" data-node-type="video">Film</a>`,
    });

    await runBackfill();

    expect(await findDescription(lesson.id)).toEqual({
      en: `<p>Intro &amp; "quotes"</p><div data-node-type="video" data-source-type="internal" data-provider="self" data-src="${lessonVideoUrl(storedVideo.id)}" data-index="0"></div>${YOUTUBE_VIDEO}`,
      pl: `<a data-src="${lessonVideoUrl(bunnyVideo.id, "")}" data-node-type="video" data-source-type="internal" data-provider="bunny">Film</a>`,
    });
  });

  it("marks uploaded videos in news and articles", async () => {
    const video = await arrangeVideo();
    const newsUrl = `${HOST}/api/news/news-resource/${video.id}`;
    const articleUrl = `${HOST}/api/articles/articles-resource/${video.id}`;
    const newsItem = await createNewsFactory(db).create({
      content: `<div data-node-type="video" data-src="${newsUrl}"></div>`,
    });
    const article = await createArticleFactory(db).create({
      content: `<div data-node-type="video" data-source-type="external" data-provider="unknown" data-src="${articleUrl}"></div>`,
    });

    await runBackfill();

    const [savedNews] = await db.select().from(news).where(eq(news.id, newsItem.id));
    const [savedArticle] = await db.select().from(articles).where(eq(articles.id, article.id));

    expect(savedNews.content).toEqual({
      en: `<div data-node-type="video" data-source-type="internal" data-provider="self" data-src="${newsUrl}"></div>`,
    });
    expect(savedArticle.content).toEqual({
      en: `<div data-node-type="video" data-source-type="internal" data-provider="self" data-src="${articleUrl}"></div>`,
    });
  });

  it("leaves content that does not point to a video of the same tenant unchanged", async () => {
    const image = await createResourceFactory(db).create();
    const otherTenant = await createTenantFactory(dbAdmin).create();
    const [otherTenantVideo] = await dbAdmin
      .insert(resources)
      .values({ reference: "video.mp4", contentType: "video/mp4", tenantId: otherTenant.id })
      .returning();
    const markedVideo = await arrangeVideo("bunny-22222222-2222-4222-8222-222222222222");
    const description = {
      en: [
        `<div data-node-type="video" data-src="${lessonVideoUrl(image.id)}"></div>`,
        `<div data-node-type="video" data-src="${lessonVideoUrl(otherTenantVideo.id)}"></div>`,
        `<div data-node-type="video" data-src="${lessonVideoUrl(crypto.randomUUID())}"></div>`,
        `<div data-node-type="video" data-source-type="internal" data-provider="bunny" data-src="${lessonVideoUrl(markedVideo.id)}"></div>`,
        `<div data-node-type="downloadable-file" data-src="${lessonVideoUrl(markedVideo.id)}"></div>`,
        YOUTUBE_VIDEO,
      ].join(""),
    };
    const lesson = await arrangeLesson(description);

    await runBackfill();

    expect(await findDescription(lesson.id)).toEqual(description);
  });

  it("changes nothing when it runs again", async () => {
    const video = await arrangeVideo();
    const lesson = await arrangeLesson({
      en: `<div data-node-type="video" data-src="${lessonVideoUrl(video.id)}"></div>`,
    });

    await runBackfill();
    const repairedDescription = await findDescription(lesson.id);
    await runBackfill();

    expect(await findDescription(lesson.id)).toEqual(repairedDescription);
  });
});
