import { NEWS_STATUS } from "@repo/shared";
import request from "supertest";

import { CreateNewsEvent, DeleteNewsEvent, UpdateNewsEvent } from "src/events";
import { SEARCH_DOCUMENT_TYPES } from "src/global-search/global-search.constants";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { NEWS_TABLES, createNewsHelpers } from "../../../test/helpers/news";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

describe("News activity and search indexing (e2e)", () => {
  let app: INestApplication;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createNewsHelpers>;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

    app = e2e.app;
    dbAdmin = app.get(DB_ADMIN);
    helpers = createNewsHelpers({
      db: app.get(DB),
      runInTenant: (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, NEWS_TABLES);
    await helpers.arrangeNewsSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, NEWS_TABLES);
  });

  const arrangeAdminWithNews = async (title = "Original title") => {
    const admin = await helpers.arrangeAdmin();
    const cookie = await cookieFor(admin, app);
    const existingNews = await helpers.arrangeNews({ authorId: admin.id, title });

    return { admin, cookie, existingNews };
  };

  const findTitleDocuments = async (newsId: UUIDType) => {
    const documents = await helpers.findSearchDocuments(newsId);

    return documents
      .filter(({ documentType }) => documentType === SEARCH_DOCUMENT_TYPES.TITLE)
      .map(({ language, content }) => ({ language, content }));
  };

  const updateTranslations = (newsId: UUIDType, cookie: string, translations: object[]) =>
    request(app.getHttpServer())
      .patch(`/api/news/${newsId}`)
      .set("Cookie", cookie)
      .field("translations", JSON.stringify(translations));

  describe("creating news", () => {
    it("records the created draft and indexes its placeholder title", async () => {
      const creator = await helpers.arrangeContentCreator();

      const response = await request(app.getHttpServer())
        .post("/api/news")
        .set("Cookie", await cookieFor(creator, app))
        .send({ language: "pl" })
        .expect(201);
      const newsId = response.body.data.id;

      expect(await helpers.findNewsOutboxEvents()).toEqual([
        {
          eventType: CreateNewsEvent.name,
          payload: {
            newsCreationData: expect.objectContaining({
              newsId,
              language: "pl",
              actor: expect.objectContaining({ userId: creator.id }),
              createdNews: expect.objectContaining({
                title: "Aktualności bez tytułu",
                status: NEWS_STATUS.DRAFT,
                baseLanguage: "pl",
                availableLocales: ["pl"],
              }),
            }),
          },
        },
      ]);
      expect(await findTitleDocuments(newsId)).toEqual([
        { language: "pl", content: "Aktualności bez tytułu" },
      ]);
    });
  });

  describe("updating news", () => {
    it("records the news before and after the update and reindexes it", async () => {
      const { admin, cookie, existingNews } = await arrangeAdminWithNews();

      await updateTranslations(existingNews.id, cookie, [
        { language: "en", title: "Updated title" },
      ]).expect(200);

      expect(await helpers.findNewsOutboxEvents()).toEqual([
        {
          eventType: UpdateNewsEvent.name,
          payload: {
            newsUpdateData: expect.objectContaining({
              newsId: existingNews.id,
              action: "update",
              language: "en",
              actor: expect.objectContaining({ userId: admin.id }),
              previousNewsData: expect.objectContaining({ title: "Original title" }),
              updatedNewsData: expect.objectContaining({ title: "Updated title" }),
            }),
          },
        },
      ]);
      expect(await findTitleDocuments(existingNews.id)).toEqual([
        { language: "en", content: "Updated title" },
      ]);
    });

    it("records nothing when an update leaves the news unchanged", async () => {
      const { cookie, existingNews } = await arrangeAdminWithNews();

      await request(app.getHttpServer())
        .patch(`/api/news/${existingNews.id}`)
        .set("Cookie", cookie)
        .field("translations", "[]")
        .field("isPublic", "true")
        .expect(200);

      expect(await helpers.findNewsOutboxEvents()).toEqual([]);
    });

    it("records nothing and keeps the news when an update is rejected", async () => {
      const { cookie, existingNews } = await arrangeAdminWithNews();

      await updateTranslations(existingNews.id, cookie, [
        { language: "en", title: "First" },
        { language: "en", title: "Second" },
      ]).expect(400);

      expect(await helpers.findNewsOutboxEvents()).toEqual([]);
      expect(await helpers.findNews(existingNews.id)).toMatchObject({
        title: { en: "Original title" },
      });
    });
  });

  describe("managing languages", () => {
    it("records an added language", async () => {
      const { cookie, existingNews } = await arrangeAdminWithNews();

      await request(app.getHttpServer())
        .post(`/api/news/${existingNews.id}`)
        .set("Cookie", cookie)
        .send({ language: "pl" })
        .expect(201);

      expect(await helpers.findNewsOutboxEvents()).toEqual([
        {
          eventType: UpdateNewsEvent.name,
          payload: {
            newsUpdateData: expect.objectContaining({
              newsId: existingNews.id,
              action: "add_language",
              language: "pl",
              previousNewsData: expect.objectContaining({ availableLocales: ["en"] }),
              updatedNewsData: expect.objectContaining({ availableLocales: ["en", "pl"] }),
            }),
          },
        },
      ]);
    });

    it("keeps every language when two are added at the same time", async () => {
      const { cookie, existingNews } = await arrangeAdminWithNews();
      const addLanguage = (language: string) =>
        request(app.getHttpServer())
          .post(`/api/news/${existingNews.id}`)
          .set("Cookie", cookie)
          .send({ language });

      const responses = await Promise.all([addLanguage("pl"), addLanguage("de")]);

      expect(responses.map(({ status }) => status)).toEqual([201, 201]);
      expect((await helpers.findNews(existingNews.id))?.availableLocales).toEqual(
        expect.arrayContaining(["en", "pl", "de"]),
      );
    });

    it("records a removed language and drops it from the search index", async () => {
      const { cookie, existingNews } = await arrangeAdminWithNews();
      await updateTranslations(existingNews.id, cookie, [
        { language: "pl", title: "Polski tytul" },
      ]).expect(200);

      await request(app.getHttpServer())
        .delete(`/api/news/${existingNews.id}/language?language=pl`)
        .set("Cookie", cookie)
        .expect(200);

      const events = await helpers.findNewsOutboxEvents();
      expect(events.at(-1)).toEqual({
        eventType: UpdateNewsEvent.name,
        payload: {
          newsUpdateData: expect.objectContaining({
            newsId: existingNews.id,
            action: "remove_language",
            language: "pl",
            previousNewsData: expect.objectContaining({ availableLocales: ["en", "pl"] }),
            updatedNewsData: expect.objectContaining({ availableLocales: ["en"] }),
          }),
        },
      });
      expect(await findTitleDocuments(existingNews.id)).toEqual([
        { language: "en", content: "Original title" },
      ]);
    });
  });

  describe("deleting news", () => {
    it("records the deleted news and removes it from the search index", async () => {
      const { admin, cookie, existingNews } = await arrangeAdminWithNews();
      await updateTranslations(existingNews.id, cookie, [
        { language: "en", title: "Indexed title" },
      ]).expect(200);

      await request(app.getHttpServer())
        .delete(`/api/news/${existingNews.id}`)
        .set("Cookie", cookie)
        .expect(200);

      const events = await helpers.findNewsOutboxEvents();
      expect(events.at(-1)).toEqual({
        eventType: DeleteNewsEvent.name,
        payload: {
          newsDeleteData: expect.objectContaining({
            newsId: existingNews.id,
            title: "Indexed title",
            baseLanguage: "en",
            availableLocales: ["en"],
            actor: expect.objectContaining({ userId: admin.id }),
          }),
        },
      });
      expect(await helpers.findSearchDocuments(existingNews.id)).toEqual([]);
    });

    it("records one deletion when the same news is deleted twice at the same time", async () => {
      const { cookie, existingNews } = await arrangeAdminWithNews();
      const deleteNews = () =>
        request(app.getHttpServer()).delete(`/api/news/${existingNews.id}`).set("Cookie", cookie);

      const responses = await Promise.all([deleteNews(), deleteNews()]);

      expect(responses.map(({ status }) => status).sort()).toEqual([200, 404]);
      const deleteEvents = (await helpers.findNewsOutboxEvents()).filter(
        ({ eventType }) => eventType === DeleteNewsEvent.name,
      );
      expect(deleteEvents).toHaveLength(1);
    });

    it("answers not found and records nothing when the news is already deleted", async () => {
      const admin = await helpers.arrangeAdmin();
      const archivedNews = await helpers.arrangeNews({ authorId: admin.id, archived: true });

      await request(app.getHttpServer())
        .delete(`/api/news/${archivedNews.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(404);

      expect(await helpers.findNewsOutboxEvents()).toEqual([]);
    });
  });
});
