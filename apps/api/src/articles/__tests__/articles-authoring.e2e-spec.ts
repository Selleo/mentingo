import { ARTICLE_STATUS } from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { createArticlesE2EContext, type ArticleHelpers } from "../../../test/helpers/articles";
import { PDF_FILE } from "../../../test/helpers/news";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  ARTICLE_LANGUAGE_CHANGES,
  ARTICLE_LANGUAGE_REJECTION_CASES,
  ARTICLE_PLACEHOLDER_CASES,
  ARTICLE_UPDATE_REJECTION_CASES,
  ARTICLE_WRITE_ACTIONS,
  FORBIDDEN_AUTHORS,
  FORBIDDEN_AUTHOR_CASES,
  type ArticleLanguageChange,
  type ArticleWriteAction,
  type ForbiddenAuthor,
} from "./articles-authoring.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

const s3ServiceDouble = createS3ServiceDouble();

describe("Article authoring (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ArticleHelpers;

  beforeAll(async () => {
    ({ app, db, dbAdmin, helpers } = await createArticlesE2EContext({
      customProviders: [provideS3ServiceDouble(s3ServiceDouble)],
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAllTables(dbAdmin, db);
    await helpers.arrangeArticleSettings();
    resetS3ServiceDouble(s3ServiceDouble, {
      body: PDF_FILE,
      contentType: "application/pdf",
      etag: '"article-file"',
    });
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  const arrangeAuthorWithArticle = async () => {
    const author = await helpers.arrangeContentCreator();
    const cookie = await cookieFor(author, app);
    const article = await helpers.arrangeArticle({ authorId: author.id, title: "Original" });

    return { author, cookie, article };
  };

  const updateTranslations = (articleId: UUIDType, cookie: string, translations: object[]) =>
    request(app.getHttpServer())
      .patch(`/api/articles/${articleId}`)
      .set("Cookie", cookie)
      .field("translations", JSON.stringify(translations));

  const withCookie = (pendingRequest: request.Test, cookie?: string) =>
    cookie ? pendingRequest.set("Cookie", cookie) : pendingRequest;

  const sendWriteRequest = (action: ArticleWriteAction, articleId: UUIDType, cookie?: string) => {
    const server = request(app.getHttpServer());

    return match(action)
      .with(ARTICLE_WRITE_ACTIONS.UPDATE, () =>
        withCookie(server.patch(`/api/articles/${articleId}`), cookie).field(
          "translations",
          JSON.stringify([{ language: "en", title: "Taken over" }]),
        ),
      )
      .with(ARTICLE_WRITE_ACTIONS.DELETE, () =>
        withCookie(server.delete(`/api/articles/${articleId}`), cookie),
      )
      .with(ARTICLE_WRITE_ACTIONS.ADD_LANGUAGE, () =>
        withCookie(server.post(`/api/articles/article/${articleId}`), cookie).send({
          language: "pl",
        }),
      )
      .with(ARTICLE_WRITE_ACTIONS.REMOVE_LANGUAGE, () =>
        withCookie(server.delete(`/api/articles/${articleId}/language?language=pl`), cookie),
      )
      .with(ARTICLE_WRITE_ACTIONS.UPLOAD, () =>
        withCookie(server.post(`/api/articles/${articleId}/upload`), cookie)
          .field("language", "en")
          .field("title", "Guide")
          .field("description", "")
          .attach("file", PDF_FILE, { filename: "guide.pdf", contentType: "application/pdf" }),
      )
      .with(ARTICLE_WRITE_ACTIONS.PREVIEW, () =>
        withCookie(server.post("/api/articles/preview"), cookie).send({
          articleId,
          language: "en",
          content: "<p>Preview</p>",
        }),
      )
      .exhaustive();
  };

  describe("creating articles", () => {
    it.each(ARTICLE_PLACEHOLDER_CASES)(
      "publishes a new $language article titled $placeholder",
      async ({ language, placeholder }) => {
        const creator = await helpers.arrangeContentCreator();
        const section = await helpers.arrangeTranslatedSection({ [language]: "Section" });

        const response = await request(app.getHttpServer())
          .post("/api/articles/article")
          .set("Cookie", await cookieFor(creator, app))
          .send({ language, sectionId: section.id })
          .expect(201);

        expect(response.body.data).toEqual({ id: expect.any(String), title: placeholder });
        expect(await helpers.findArticle(response.body.data.id)).toMatchObject({
          title: { [language]: placeholder },
          summary: {},
          content: {},
          status: ARTICLE_STATUS.PUBLISHED,
          isPublic: true,
          archived: false,
          publishedAt: expect.any(String),
          baseLanguage: language,
          availableLocales: [language],
          authorId: creator.id,
          articleSectionId: section.id,
        });
      },
    );

    it("answers not found for a section that does not exist", async () => {
      const admin = await helpers.arrangeAdmin();

      const response = await request(app.getHttpServer())
        .post("/api/articles/article")
        .set("Cookie", await cookieFor(admin, app))
        .send({ language: "en", sectionId: UNKNOWN_ID })
        .expect(404);

      expect(response.body.message).toBe("adminArticleView.toast.notFoundError");
    });
  });

  describe("article languages", () => {
    const requestLanguageChange = (
      change: ArticleLanguageChange,
      articleId: UUIDType,
      cookie: string,
    ) =>
      match(change)
        .with(ARTICLE_LANGUAGE_CHANGES.ADD_EXISTING, () =>
          request(app.getHttpServer())
            .post(`/api/articles/article/${articleId}`)
            .set("Cookie", cookie)
            .send({ language: "pl" }),
        )
        .with(ARTICLE_LANGUAGE_CHANGES.REMOVE_BASE, ARTICLE_LANGUAGE_CHANGES.REMOVE_ONLY, () =>
          request(app.getHttpServer())
            .delete(`/api/articles/${articleId}/language?language=en`)
            .set("Cookie", cookie),
        )
        .with(ARTICLE_LANGUAGE_CHANGES.REMOVE_MISSING, () =>
          request(app.getHttpServer())
            .delete(`/api/articles/${articleId}/language?language=pl`)
            .set("Cookie", cookie),
        )
        .exhaustive();

    it.each(ARTICLE_LANGUAGE_REJECTION_CASES)(
      "rejects $change",
      async ({ change, locales, error }) => {
        const admin = await helpers.arrangeAdmin();
        const translations = Object.fromEntries(
          locales.map((language) => [language, { title: `${language} title` }]),
        );
        const article = await helpers.arrangeTranslatedArticle(
          { authorId: admin.id },
          translations,
        );

        const response = await requestLanguageChange(
          change,
          article.id,
          await cookieFor(admin, app),
        );

        expect(response.status).toBe(400);
        expect(response.body.message).toBe(error);
        expect(await helpers.findArticle(article.id)).toMatchObject({ availableLocales: locales });
      },
    );

    it("gives an added language a placeholder title and keeps the other translations", async () => {
      const { cookie, article } = await arrangeAuthorWithArticle();

      const response = await request(app.getHttpServer())
        .post(`/api/articles/article/${article.id}`)
        .set("Cookie", cookie)
        .send({ language: "pl" })
        .expect(201);

      expect(response.body.data).toEqual({ id: article.id, title: "Artykuł bez tytułu" });
      expect(await helpers.findArticle(article.id)).toMatchObject({
        availableLocales: ["en", "pl"],
        title: { en: "Original", pl: "Artykuł bez tytułu" },
      });
    });

    it("drops every field of a removed language", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await helpers.arrangeTranslatedArticle(
        { authorId: admin.id },
        {
          en: { title: "Title", summary: "Summary", content: "<p>Content</p>" },
          pl: { title: "Tytul", summary: "Streszczenie", content: "<p>Tresc</p>" },
        },
      );

      await request(app.getHttpServer())
        .delete(`/api/articles/${article.id}/language?language=pl`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(await helpers.findArticle(article.id)).toMatchObject({
        availableLocales: ["en"],
        title: { en: "Title" },
        summary: { en: "Summary" },
        content: { en: "<p>Content</p>" },
      });
    });
  });

  describe("editing articles", () => {
    it.each(ARTICLE_UPDATE_REJECTION_CASES)(
      "rejects an update that $update",
      async ({ translations }) => {
        const { cookie, article } = await arrangeAuthorWithArticle();

        const response = await updateTranslations(article.id, cookie, [...translations]);

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("adminArticleView.toast.updateError");
        expect(await helpers.findArticle(article.id)).toMatchObject({
          title: { en: "Original" },
          availableLocales: ["en"],
        });
      },
    );

    it("accepts a blank title while the article is a draft", async () => {
      const author = await helpers.arrangeContentCreator();
      const draft = await helpers.arrangeArticle({
        authorId: author.id,
        status: ARTICLE_STATUS.DRAFT,
      });

      await updateTranslations(draft.id, await cookieFor(author, app), [
        { language: "en", title: "" },
      ]).expect(200);

      expect(await helpers.findArticle(draft.id)).toMatchObject({ title: { en: "" } });
    });

    it("records the admin who edited another author's article", async () => {
      const { author, article } = await arrangeAuthorWithArticle();
      const admin = await helpers.arrangeAdmin();

      const response = await updateTranslations(article.id, await cookieFor(admin, app), [
        { language: "en", title: "Edited by admin" },
      ]).expect(200);

      expect(response.body.data).toEqual({ id: article.id, title: "Edited by admin" });
      expect(await helpers.findArticle(article.id)).toMatchObject({
        authorId: author.id,
        updatedBy: admin.id,
        title: { en: "Edited by admin" },
      });
    });

    it("changes only the visibility when no translation is sent", async () => {
      const { cookie, article } = await arrangeAuthorWithArticle();

      await request(app.getHttpServer())
        .patch(`/api/articles/${article.id}`)
        .set("Cookie", cookie)
        .field("translations", "[]")
        .field("isPublic", "false")
        .expect(200);

      expect(await helpers.findArticle(article.id)).toMatchObject({
        isPublic: false,
        title: { en: "Original" },
      });
    });

    it("answers not found when an admin edits an article that does not exist", async () => {
      const admin = await helpers.arrangeAdmin();

      const response = await updateTranslations(UNKNOWN_ID, await cookieFor(admin, app), [
        { language: "en", title: "Ghost" },
      ]);

      expect(response.status).toBe(404);
      expect(response.body.message).toBe("adminArticleView.toast.notFoundError");
    });
  });

  describe("deleting articles", () => {
    it("archives the article and hides it from readers", async () => {
      const { author, cookie, article } = await arrangeAuthorWithArticle();

      await request(app.getHttpServer())
        .delete(`/api/articles/${article.id}`)
        .set("Cookie", cookie)
        .expect(200);

      const list = await request(app.getHttpServer()).get("/api/articles?language=en").expect(200);
      expect(list.body).toEqual([]);
      await request(app.getHttpServer()).get(`/api/articles/${article.id}?language=en`).expect(404);
      expect(await helpers.findArticle(article.id)).toMatchObject({
        archived: true,
        isPublic: false,
        updatedBy: author.id,
      });
    });

    it("treats deleting an already deleted article as done", async () => {
      const { cookie, article } = await arrangeAuthorWithArticle();

      await request(app.getHttpServer())
        .delete(`/api/articles/${article.id}`)
        .set("Cookie", cookie)
        .expect(200);
      await request(app.getHttpServer())
        .delete(`/api/articles/${article.id}`)
        .set("Cookie", cookie)
        .expect(200);

      expect(await helpers.findArticle(article.id)).toMatchObject({ archived: true });
    });

    it("answers not found when an admin deletes an article that does not exist", async () => {
      const admin = await helpers.arrangeAdmin();

      await request(app.getHttpServer())
        .delete(`/api/articles/${UNKNOWN_ID}`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(404);
    });
  });

  describe("authoring permissions", () => {
    it.each(Object.values(ARTICLE_WRITE_ACTIONS).map((action) => ({ action })))(
      "stops a content creator who tries to $action another author's article",
      async ({ action }) => {
        const owner = await helpers.arrangeContentCreator();
        const otherCreator = await helpers.arrangeContentCreator();
        const article = await helpers.arrangeTranslatedArticle(
          { authorId: owner.id },
          { en: { title: "Owned" }, pl: { title: "Wlasny" } },
        );

        const response = await sendWriteRequest(
          action,
          article.id,
          await cookieFor(otherCreator, app),
        );

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("common.toast.noAccess");
        expect(await helpers.findArticle(article.id)).toMatchObject({
          title: { en: "Owned", pl: "Wlasny" },
          availableLocales: ["en", "pl"],
          archived: false,
          updatedBy: null,
        });
        expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
      },
    );

    it.each(FORBIDDEN_AUTHOR_CASES)(
      "answers $status to $author on every article write endpoint",
      async ({ author, status }) => {
        const owner = await helpers.arrangeContentCreator();
        const article = await helpers.arrangeArticle({ authorId: owner.id });
        const cookie = await match<ForbiddenAuthor>(author)
          .with(FORBIDDEN_AUTHORS.VISITOR, () => Promise.resolve(undefined))
          .with(FORBIDDEN_AUTHORS.STUDENT, async () =>
            cookieFor(await helpers.arrangeStudent(), app),
          )
          .with(FORBIDDEN_AUTHORS.TRAINER, async () =>
            cookieFor(await helpers.arrangeTrainer(), app),
          )
          .exhaustive();

        const responses = await Promise.all(
          Object.values(ARTICLE_WRITE_ACTIONS).map((action) =>
            sendWriteRequest(action, article.id, cookie),
          ),
        );
        const creationResponses = await Promise.all([
          withCookie(request(app.getHttpServer()).post("/api/articles/section"), cookie).send({
            language: "en",
          }),
          withCookie(request(app.getHttpServer()).post("/api/articles/article"), cookie).send({
            language: "en",
            sectionId: article.articleSectionId,
          }),
        ]);

        expect([...responses, ...creationResponses].map((response) => response.status)).toEqual(
          Array(responses.length + creationResponses.length).fill(status),
        );
        expect(await helpers.findArticle(article.id)).toMatchObject({
          archived: false,
          updatedBy: null,
        });
      },
    );

    it("lets a content creator manage the articles they wrote", async () => {
      const { cookie, article } = await arrangeAuthorWithArticle();

      await sendWriteRequest(ARTICLE_WRITE_ACTIONS.ADD_LANGUAGE, article.id, cookie).expect(201);
      await sendWriteRequest(ARTICLE_WRITE_ACTIONS.UPDATE, article.id, cookie).expect(200);
      await sendWriteRequest(ARTICLE_WRITE_ACTIONS.REMOVE_LANGUAGE, article.id, cookie).expect(200);
      await sendWriteRequest(ARTICLE_WRITE_ACTIONS.PREVIEW, article.id, cookie).expect(201);
      await sendWriteRequest(ARTICLE_WRITE_ACTIONS.UPLOAD, article.id, cookie).expect(201);
      await sendWriteRequest(ARTICLE_WRITE_ACTIONS.DELETE, article.id, cookie).expect(200);

      expect(await helpers.findArticle(article.id)).toMatchObject({
        title: { en: "Taken over" },
        availableLocales: ["en"],
        archived: true,
      });
    });
  });
});
