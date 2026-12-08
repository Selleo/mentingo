import { ARTICLE_STATUS } from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { createArticlesE2EContext, type ArticleHelpers } from "../../../test/helpers/articles";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  ARTICLE_DETAIL_ACCESS_CASES,
  ARTICLE_FEATURE_ACCESS_CASES,
  ARTICLE_READERS,
  ARTICLE_READ_ENDPOINTS,
  ARTICLE_STATES,
  FEATURE_ACCESS_OUTCOMES,
  READ_MODES,
  READ_OUTCOMES,
  type ArticleReadEndpoint,
  type ArticleReader,
  type ArticleState,
} from "./articles-visibility.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { INestApplication } from "@nestjs/common";
import type { SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

describe("Article visibility (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ArticleHelpers;

  beforeAll(async () => {
    ({ app, db, dbAdmin, helpers } = await createArticlesE2EContext());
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

  const getAs = (path: string, cookie?: string) => {
    const pendingRequest = request(app.getHttpServer()).get(path);

    return cookie ? pendingRequest.set("Cookie", cookie) : pendingRequest;
  };

  const arrangeArticleIn = (state: ArticleState, authorId: UUIDType) =>
    match(state)
      .with(ARTICLE_STATES.PUBLIC_PUBLISHED, () => helpers.arrangeArticle({ authorId }))
      .with(ARTICLE_STATES.PRIVATE_PUBLISHED, () =>
        helpers.arrangeArticle({ authorId, isPublic: false }),
      )
      .with(ARTICLE_STATES.DRAFT, () =>
        helpers.arrangeArticle({ authorId, status: ARTICLE_STATUS.DRAFT }),
      )
      .with(ARTICLE_STATES.ARCHIVED, () =>
        helpers.arrangeArticle({ authorId, archived: true, isPublic: false }),
      )
      .exhaustive();

  const arrangeReaderCookie = (reader: ArticleReader, author: UserWithCredentials) =>
    match(reader)
      .with(ARTICLE_READERS.VISITOR, () => Promise.resolve(undefined))
      .with(ARTICLE_READERS.STUDENT, async () => cookieFor(await helpers.arrangeStudent(), app))
      .with(ARTICLE_READERS.OTHER_CREATOR, async () =>
        cookieFor(await helpers.arrangeContentCreator(), app),
      )
      .with(ARTICLE_READERS.AUTHOR, () => cookieFor(author, app))
      .with(ARTICLE_READERS.ADMIN, async () => cookieFor(await helpers.arrangeAdmin(), app))
      .exhaustive();

  const readEndpointPath = (endpoint: ArticleReadEndpoint, articleId: UUIDType) =>
    match(endpoint)
      .with(ARTICLE_READ_ENDPOINTS.LIST, () => "/api/articles?language=en")
      .with(ARTICLE_READ_ENDPOINTS.DETAILS, () => `/api/articles/${articleId}?language=en`)
      .with(ARTICLE_READ_ENDPOINTS.TABLE_OF_CONTENTS, () => "/api/articles/toc?language=en")
      .exhaustive();

  const listedIds = (body: { id: UUIDType }[]) => body.map(({ id }) => id);

  describe("article details", () => {
    it.each(ARTICLE_DETAIL_ACCESS_CASES)(
      "$reader $outcome $state when $mode",
      async ({ reader, state, mode, outcome }) => {
        const author = await helpers.arrangeContentCreator();
        const article = await arrangeArticleIn(state, author.id);
        const cookie = await arrangeReaderCookie(reader, author);
        const isDraftMode = mode === READ_MODES.EDITING;

        const response = await getAs(
          `/api/articles/${article.id}?language=en&isDraftMode=${isDraftMode}`,
          cookie,
        );

        match(outcome)
          .with(READ_OUTCOMES.SHOWN, () => {
            expect(response.status).toBe(200);
            expect(response.body.data).toMatchObject({ id: article.id, authorId: author.id });
          })
          .with(READ_OUTCOMES.NOT_FOUND, () => {
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("adminArticleView.toast.notFoundError");
          })
          .exhaustive();
      },
    );

    it("serves the translation of the requested language to a visitor", async () => {
      const author = await helpers.arrangeContentCreator();
      const section = await helpers.arrangeTranslatedSection({ en: "Guides", pl: "Poradniki" });
      const article = await helpers.arrangeTranslatedArticle(
        { authorId: author.id, articleSectionId: section.id },
        {
          en: { title: "English title", summary: "English summary", content: "<p>English</p>" },
          pl: { title: "Polski tytul", summary: "Polskie streszczenie", content: "<p>Polski</p>" },
        },
      );

      const response = await getAs(`/api/articles/${article.id}?language=pl`).expect(200);

      expect(response.body.data).toMatchObject({
        title: "Polski tytul",
        summary: "Polskie streszczenie",
        plainContent: "<p>Polski</p>",
        baseLanguage: "en",
        availableLocales: ["en", "pl"],
      });
    });

    it("hides a translated article from a visitor while its section lacks that language", async () => {
      const admin = await helpers.arrangeAdmin();
      const section = await helpers.arrangeSection();
      const article = await helpers.arrangeTranslatedArticle(
        { authorId: admin.id, articleSectionId: section.id },
        { en: { title: "English title" }, pl: { title: "Polski tytul" } },
      );

      const visitorResponse = await getAs(`/api/articles/${article.id}?language=pl`).expect(404);
      const adminResponse = await getAs(
        `/api/articles/${article.id}?language=pl`,
        await cookieFor(admin, app),
      ).expect(200);

      expect(visitorResponse.body.message).toBe("adminArticleView.toast.notFoundError");
      expect(adminResponse.body.data.title).toBe("Polski tytul");
    });

    it("answers not found for an article that does not exist", async () => {
      const admin = await helpers.arrangeAdmin();

      await getAs(
        "/api/articles/00000000-0000-4000-8000-000000000000?language=en",
        await cookieFor(admin, app),
      ).expect(404);
    });
  });

  describe("reading between articles", () => {
    const publishedAt = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

    const arrangePublishedSeries = async (authorId: UUIDType) => {
      const oldest = await helpers.arrangeArticle({ authorId, publishedAt: publishedAt(1) });
      const middle = await helpers.arrangeArticle({ authorId, publishedAt: publishedAt(3) });
      const privateNewer = await helpers.arrangeArticle({
        authorId,
        publishedAt: publishedAt(4),
        isPublic: false,
      });
      const newest = await helpers.arrangeArticle({ authorId, publishedAt: publishedAt(5) });

      return { oldest, middle, privateNewer, newest };
    };

    const neighboursOf = async (articleId: UUIDType, cookie?: string) => {
      const response = await getAs(`/api/articles/${articleId}?language=en`, cookie).expect(200);
      const { previousArticle, nextArticle } = response.body.data;

      return { previousArticle, nextArticle };
    };

    it("links an article to its closest published neighbours by publish date", async () => {
      const author = await helpers.arrangeContentCreator();
      const { oldest, middle, privateNewer } = await arrangePublishedSeries(author.id);
      await helpers.arrangeArticle({ authorId: author.id, status: ARTICLE_STATUS.DRAFT });
      await helpers.arrangeArticle({
        authorId: author.id,
        publishedAt: publishedAt(2),
        archived: true,
      });

      expect(await neighboursOf(middle.id, await cookieFor(author, app))).toEqual({
        previousArticle: oldest.id,
        nextArticle: privateNewer.id,
      });
    });

    it("skips neighbours a visitor cannot read", async () => {
      const author = await helpers.arrangeContentCreator();
      const { oldest, middle, newest } = await arrangePublishedSeries(author.id);

      expect(await neighboursOf(middle.id)).toEqual({
        previousArticle: oldest.id,
        nextArticle: newest.id,
      });
    });

    it("has no neighbours at either end of the series", async () => {
      const author = await helpers.arrangeContentCreator();
      const { oldest, newest } = await arrangePublishedSeries(author.id);

      expect(await neighboursOf(oldest.id)).toMatchObject({ previousArticle: null });
      expect(await neighboursOf(newest.id)).toMatchObject({ nextArticle: null });
    });
  });

  describe("article list", () => {
    it("lists published articles newest first and leaves drafts and archived articles out", async () => {
      const admin = await helpers.arrangeAdmin();
      const older = await helpers.arrangeArticle({
        authorId: admin.id,
        publishedAt: new Date(Date.UTC(2026, 0, 1)).toISOString(),
      });
      const newer = await helpers.arrangeArticle({
        authorId: admin.id,
        publishedAt: new Date(Date.UTC(2026, 1, 1)).toISOString(),
      });
      await helpers.arrangeArticle({ authorId: admin.id, status: ARTICLE_STATUS.DRAFT });
      await helpers.arrangeArticle({ authorId: admin.id, archived: true, isPublic: false });

      const response = await getAs("/api/articles?language=en", await cookieFor(admin, app)).expect(
        200,
      );

      expect(listedIds(response.body)).toEqual([newer.id, older.id]);
    });

    it("lists only articles a visitor can read in the requested language", async () => {
      const author = await helpers.arrangeContentCreator();
      const englishSection = await helpers.arrangeSection();
      const bilingualSection = await helpers.arrangeTranslatedSection({
        en: "Guides",
        pl: "Poradniki",
      });
      const readable = await helpers.arrangeTranslatedArticle(
        { authorId: author.id, articleSectionId: bilingualSection.id },
        { en: { title: "Readable" }, pl: { title: "Czytelny" } },
      );
      await helpers.arrangeTranslatedArticle(
        { authorId: author.id, articleSectionId: englishSection.id },
        { en: { title: "Section not translated" }, pl: { title: "Sekcja bez tlumaczenia" } },
      );
      await helpers.arrangeArticle({ authorId: author.id, articleSectionId: bilingualSection.id });

      const response = await getAs("/api/articles?language=pl").expect(200);

      expect(response.body).toEqual([
        expect.objectContaining({ id: readable.id, title: "Czytelny", authorDeleted: false }),
      ]);
    });

    it("lists only the drafts that are not archived", async () => {
      const admin = await helpers.arrangeAdmin();
      const draft = await helpers.arrangeArticle({
        authorId: admin.id,
        status: ARTICLE_STATUS.DRAFT,
      });
      await helpers.arrangeArticle({
        authorId: admin.id,
        status: ARTICLE_STATUS.DRAFT,
        archived: true,
      });

      const response = await getAs(
        "/api/articles/drafts?language=en",
        await cookieFor(admin, app),
      ).expect(200);

      expect(listedIds(response.body)).toEqual([draft.id]);
    });

    it("rejects the drafts list for a student", async () => {
      const student = await helpers.arrangeStudent();

      await getAs("/api/articles/drafts?language=en", await cookieFor(student, app)).expect(403);
    });
  });

  describe("article feature settings", () => {
    it.each(ARTICLE_FEATURE_ACCESS_CASES)(
      "$reader $outcome when articles are enabled: $articlesEnabled and open to visitors: $unregisteredUserArticlesAccessibility",
      async ({ reader, articlesEnabled, unregisteredUserArticlesAccessibility, outcome }) => {
        const author = await helpers.arrangeContentCreator();
        const article = await helpers.arrangeArticle({ authorId: author.id });
        const cookie = await arrangeReaderCookie(reader, author);
        await helpers.arrangeArticleSettings({
          articlesEnabled,
          unregisteredUserArticlesAccessibility,
        });

        const responses = await Promise.all(
          Object.values(ARTICLE_READ_ENDPOINTS).map((endpoint) =>
            getAs(readEndpointPath(endpoint, article.id), cookie),
          ),
        );

        match(outcome)
          .with(FEATURE_ACCESS_OUTCOMES.ALLOWED, () =>
            expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]),
          )
          .with(FEATURE_ACCESS_OUTCOMES.REJECTED, () =>
            expect(responses.map(({ status, body }) => [status, body.message])).toEqual([
              [400, "common.toast.noAccess"],
              [400, "common.toast.noAccess"],
              [400, "common.toast.noAccess"],
            ]),
          )
          .exhaustive();
      },
    );
  });

  describe("table of contents", () => {
    const tocFor = async (language: SupportedLanguages, cookie?: string) => {
      const response = await getAs(`/api/articles/toc?language=${language}`, cookie).expect(200);

      return response.body.data.sections;
    };

    it("orders sections by title and their articles by creation", async () => {
      const author = await helpers.arrangeContentCreator();
      const tutorials = await helpers.arrangeSection({ title: "Tutorials" });
      const basics = await helpers.arrangeSection({ title: "Basics" });
      const first = await helpers.arrangeArticle({
        authorId: author.id,
        articleSectionId: basics.id,
        title: "Written first",
        createdAt: new Date(Date.UTC(2026, 0, 1)).toISOString(),
      });
      const second = await helpers.arrangeArticle({
        authorId: author.id,
        articleSectionId: basics.id,
        title: "Written second",
        createdAt: new Date(Date.UTC(2026, 0, 2)).toISOString(),
      });

      expect(await tocFor("en")).toEqual([
        {
          id: basics.id,
          title: "Basics",
          articles: [
            { id: first.id, title: "Written first" },
            { id: second.id, title: "Written second" },
          ],
        },
        { id: tutorials.id, title: "Tutorials", articles: [] },
      ]);
    });

    it("leaves out articles a visitor cannot read while keeping their section", async () => {
      const author = await helpers.arrangeContentCreator();
      const section = await helpers.arrangeSection({ title: "Restricted" });
      await helpers.arrangeArticle({
        authorId: author.id,
        articleSectionId: section.id,
        isPublic: false,
      });
      await helpers.arrangeArticle({
        authorId: author.id,
        articleSectionId: section.id,
        archived: true,
      });

      expect(await tocFor("en")).toEqual([{ id: section.id, title: "Restricted", articles: [] }]);
    });

    it("shows section titles in the requested language", async () => {
      const section = await helpers.arrangeTranslatedSection({ en: "Guides", pl: "Poradniki" });

      expect(await tocFor("pl")).toEqual([{ id: section.id, title: "Poradniki", articles: [] }]);
    });
  });
});
