import { ARTICLE_STATUS, GLOBAL_SEARCH_RESULT_TYPES } from "@repo/shared";
import request from "supertest";

import { SEARCH_DOCUMENT_TYPES } from "src/global-search/global-search.constants";
import { SearchIndexService } from "src/global-search/search-index.service";

import { createArticlesE2EContext, type ArticleHelpers } from "../../../test/helpers/articles";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { GlobalSearchResponse } from "src/global-search/schemas/global-search.schema";

describe("Article search (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ArticleHelpers;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;

  beforeAll(async () => {
    ({ app, db, dbAdmin, helpers, runInTenant } = await createArticlesE2EContext());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAllTables(dbAdmin, db);
    await helpers.arrangeArticleSettings();
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  const indexArticle = (articleId: UUIDType) =>
    runInTenant(() => app.get(SearchIndexService).refreshArticle(articleId));

  const searchArticles = async (
    cookie: string,
    searchQuery: string,
    language: SupportedLanguages,
  ) => {
    const response = await request(app.getHttpServer())
      .get("/api/global-search")
      .query({ searchQuery, language })
      .set("Cookie", cookie)
      .expect(200);

    const { results }: GlobalSearchResponse = response.body.data;

    return results
      .filter(({ type }) => type === GLOBAL_SEARCH_RESULT_TYPES.ARTICLE)
      .map(({ id, title }) => ({ id, title }));
  };

  const arrangeBilingualArticle = async (
    sectionTitles: Partial<Record<SupportedLanguages, string>>,
  ) => {
    const author = await helpers.arrangeContentCreator();
    const section = await helpers.arrangeTranslatedSection(sectionTitles);
    const article = await helpers.arrangeTranslatedArticle(
      { authorId: author.id, articleSectionId: section.id },
      {
        en: { title: "Zebrafish habitats", summary: "Rivers", content: "<p>Shallow rivers</p>" },
        pl: { title: "Siedliska danio", summary: "Rzeki", content: "<p>Plytkie rzeki</p>" },
      },
    );
    await indexArticle(article.id);

    return article;
  };

  describe("search index", () => {
    it("indexes the placeholder title of a created article", async () => {
      const creator = await helpers.arrangeContentCreator();
      const section = await helpers.arrangeSection();

      const response = await request(app.getHttpServer())
        .post("/api/articles/article")
        .set("Cookie", await cookieFor(creator, app))
        .send({ language: "en", sectionId: section.id })
        .expect(201);

      expect(await helpers.findSearchDocuments(response.body.data.id)).toEqual([
        { documentType: SEARCH_DOCUMENT_TYPES.TITLE, language: "en", content: "Untitled Article" },
      ]);
    });

    it("reindexes the title, summary and content of every updated translation", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await helpers.arrangeArticle({ authorId: admin.id });

      await request(app.getHttpServer())
        .patch(`/api/articles/${article.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .field(
          "translations",
          JSON.stringify([
            { language: "en", title: "Tides", summary: "Moon", content: "<p>Ocean</p>" },
            {
              language: "pl",
              title: "Plywy",
              summary: "Ksiezyc",
              content: "<p>Ocean po polsku</p>",
            },
          ]),
        )
        .expect(200);

      expect(await helpers.findSearchDocuments(article.id)).toEqual([
        {
          documentType: SEARCH_DOCUMENT_TYPES.CONTENT,
          language: "en",
          content: expect.stringContaining("Ocean"),
        },
        {
          documentType: SEARCH_DOCUMENT_TYPES.CONTENT,
          language: "pl",
          content: expect.stringContaining("Ocean po polsku"),
        },
        { documentType: SEARCH_DOCUMENT_TYPES.SUMMARY, language: "en", content: "Moon" },
        { documentType: SEARCH_DOCUMENT_TYPES.SUMMARY, language: "pl", content: "Ksiezyc" },
        { documentType: SEARCH_DOCUMENT_TYPES.TITLE, language: "en", content: "Tides" },
        { documentType: SEARCH_DOCUMENT_TYPES.TITLE, language: "pl", content: "Plywy" },
      ]);
    });

    it("drops the documents of a removed language", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await arrangeBilingualArticle({ en: "Biology", pl: "Biologia" });

      await request(app.getHttpServer())
        .delete(`/api/articles/${article.id}/language?language=pl`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      const documents = await helpers.findSearchDocuments(article.id);
      expect(documents.map(({ language }) => language)).toEqual(["en", "en", "en"]);
    });

    it("removes a deleted article from the index", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await arrangeBilingualArticle({ en: "Biology", pl: "Biologia" });

      await request(app.getHttpServer())
        .delete(`/api/articles/${article.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(await helpers.findSearchDocuments(article.id)).toEqual([]);
    });
  });

  describe("global search", () => {
    it("finds an article by its translated title in the reader's language", async () => {
      const article = await arrangeBilingualArticle({ en: "Biology", pl: "Biologia" });
      const studentCookie = await cookieFor(await helpers.arrangeStudent(), app);

      expect(await searchArticles(studentCookie, "danio", "pl")).toEqual([
        { id: article.id, title: "Siedliska danio" },
      ]);
    });

    it("finds a translation for an admin but not for a student while the section lacks its language", async () => {
      const article = await arrangeBilingualArticle({ en: "Biology" });
      const studentCookie = await cookieFor(await helpers.arrangeStudent(), app);
      const adminCookie = await cookieFor(await helpers.arrangeAdmin(), app);

      expect(await searchArticles(studentCookie, "danio", "pl")).toEqual([]);
      expect(await searchArticles(adminCookie, "danio", "pl")).toEqual([
        { id: article.id, title: "Siedliska danio" },
      ]);
    });

    it("surfaces published articles but not drafts", async () => {
      const author = await helpers.arrangeContentCreator();
      const published = await helpers.arrangeArticle({
        authorId: author.id,
        title: "Zebrafish published",
      });
      const draft = await helpers.arrangeArticle({
        authorId: author.id,
        status: ARTICLE_STATUS.DRAFT,
        title: "Zebrafish draft",
      });
      await indexArticle(published.id);
      await indexArticle(draft.id);
      const adminCookie = await cookieFor(await helpers.arrangeAdmin(), app);

      expect(await searchArticles(adminCookie, "zebrafish", "en")).toEqual([
        { id: published.id, title: "Zebrafish published" },
      ]);
    });

    it("does not show articles to a reader without article access", async () => {
      await arrangeBilingualArticle({ en: "Biology", pl: "Biologia" });
      const trainerCookie = await cookieFor(await helpers.arrangeTrainer(), app);

      expect(await searchArticles(trainerCookie, "zebrafish", "en")).toEqual([]);
    });
  });
});
