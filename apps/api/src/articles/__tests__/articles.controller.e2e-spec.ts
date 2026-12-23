import { faker } from "@faker-js/faker";
import { ENTITY_TYPES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { DEFAULT_GLOBAL_SETTINGS } from "src/settings/constants/settings.constants";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { articles, resourceEntity, resources, settings, users } from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  createArticleFactory,
  createArticleSectionFactory,
} from "../../../test/factory/article.factory";
import { createResourceFactory } from "../../../test/factory/resource.factory";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { PDF_FILE, PNG_FILE } from "../../../test/helpers/news";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";

import {
  FEATURE_GUARDED_ENDPOINT_CASES,
  FEATURE_GUARDED_ENDPOINTS,
} from "./articles.controller.scenarios";

import type { FeatureGuardedEndpoint } from "./articles.controller.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

describe("ArticlesController (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let userFactory: ReturnType<typeof createUserFactory>;
  let articleFactory: ReturnType<typeof createArticleFactory>;
  let sectionFactory: ReturnType<typeof createArticleSectionFactory>;
  let settingsFactory: ReturnType<typeof createSettingsFactory>;
  let resourceFactory: ReturnType<typeof createResourceFactory>;
  const s3ServiceDouble = createS3ServiceDouble();

  const password = "Password123!";

  const createAdmin = async () => {
    return userFactory.withCredentials({ password }).withAdminSettings(db).create({
      role: SYSTEM_ROLE_SLUGS.ADMIN,
    });
  };

  const createContentCreator = async () => {
    return userFactory
      .withCredentials({ password })
      .withContentCreatorSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR });
  };

  const createTrainer = async () => {
    return userFactory
      .withCredentials({ password })
      .withTrainerSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.TRAINER });
  };

  const createStudent = async () => {
    return userFactory.withCredentials({ password }).withUserSettings(db).create();
  };

  const updateGlobalSettings = async (overrides: Partial<typeof DEFAULT_GLOBAL_SETTINGS>) => {
    await db
      .update(settings)
      .set({
        settings: settingsToJSONBuildObject({
          ...DEFAULT_GLOBAL_SETTINGS,
          ...overrides,
        }),
      })
      .where(isNull(settings.userId));
  };

  const seedGlobalSettings = async (overrides: Partial<typeof DEFAULT_GLOBAL_SETTINGS> = {}) => {
    await settingsFactory.create();
    await updateGlobalSettings(overrides);
  };

  const arrangeAttachment = (articleId: UUIDType) =>
    resourceFactory.linkedTo({ entityId: articleId, entityType: ENTITY_TYPES.ARTICLES }).create({
      reference: `articles/${faker.string.uuid()}.pdf`,
      contentType: "application/pdf",
    });

  const arrangeCover = (articleId: UUIDType) =>
    resourceFactory
      .linkedTo({
        entityId: articleId,
        entityType: ENTITY_TYPES.ARTICLES,
        relationshipType: RESOURCE_RELATIONSHIP_TYPES.COVER,
      })
      .create({
        title: { en: "cover.png" },
        description: { en: "" },
        reference: `articles/covers/${faker.string.uuid()}.png`,
        contentType: "image/png",
      });

  const findActiveCoverIds = async (articleId: UUIDType) => {
    const covers = await db
      .select({ id: resources.id })
      .from(resources)
      .innerJoin(resourceEntity, eq(resourceEntity.resourceId, resources.id))
      .where(
        and(
          eq(resourceEntity.entityId, articleId),
          eq(resourceEntity.relationshipType, RESOURCE_RELATIONSHIP_TYPES.COVER),
          eq(resources.archived, false),
        ),
      );

    return covers.map(({ id }) => id);
  };

  beforeAll(async () => {
    const { app: testApp } = await createE2ETest({
      customProviders: [provideS3ServiceDouble(s3ServiceDouble)],
    });
    app = testApp;
    db = app.get(DB);
    baseDb = app.get(DB_ADMIN);
    userFactory = createUserFactory(db);
    articleFactory = createArticleFactory(db);
    sectionFactory = createArticleSectionFactory(db);
    settingsFactory = createSettingsFactory(db);
    resourceFactory = createResourceFactory(db);
  });

  beforeEach(async () => {
    resetS3ServiceDouble(s3ServiceDouble, {
      body: PDF_FILE,
      contentType: "application/pdf",
      etag: '"article-file"',
    });
    await seedGlobalSettings({
      articlesEnabled: true,
      unregisteredUserArticlesAccessibility: true,
    });
  });

  afterEach(async () => {
    await truncateTables(baseDb, [
      "resource_entity",
      "resources",
      "articles",
      "article_sections",
      "settings",
      "credentials",
      "user_onboarding",
      "users",
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  describe("GET /api/articles", () => {
    it("returns only public published articles", async () => {
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Public" });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Public article",
        isPublic: true,
      });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Private article",
        isPublic: false,
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles?language=en")
        .expect(200);

      expect(response.body).toHaveLength(1);
      expect(response.body[0].title).toBe("Public article");
    });

    it("allows a student to read published articles with public read access", async () => {
      const student = await createStudent();
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Trainer visibility" });

      const publicArticle = await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Public article",
        isPublic: true,
      });
      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Private article",
        isPublic: false,
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles?language=en")
        .set("Cookie", await cookieFor(student, app))
        .expect(200);

      expect(response.body.map((article: { id: string }) => article.id)).toEqual(
        expect.arrayContaining([publicArticle.id]),
      );
      expect(response.body).toHaveLength(2);
    });

    it("denies article access to a trainer without public article read access", async () => {
      const trainer = await createTrainer();

      await request(app.getHttpServer())
        .get("/api/articles?language=en")
        .set("Cookie", await cookieFor(trainer, app))
        .expect(403);
    });

    it("returns private articles for authenticated admin", async () => {
      const admin = await createAdmin();
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Admin view" });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Public article",
        isPublic: true,
      });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Private article",
        isPublic: false,
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles?language=en")
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(response.body).toHaveLength(2);
      const titles = response.body.map((article: { title: string }) => article.title);
      expect(titles).toEqual(expect.arrayContaining(["Public article", "Private article"]));
    });
  });

  describe("GET /api/articles/:id", () => {
    it("identifies a deleted author in article details and list", async () => {
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Deleted author" });
      const article = await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        isPublic: true,
      });

      const activeResponse = await request(app.getHttpServer())
        .get(`/api/articles/${article.id}?language=en`)
        .expect(200);
      expect(activeResponse.body.data.authorDeleted).toBe(false);

      await db
        .update(users)
        .set({
          firstName: "deleted user",
          lastName: "deleted user",
          deletedAt: new Date().toISOString(),
        })
        .where(eq(users.id, author.id));

      const detailResponse = await request(app.getHttpServer())
        .get(`/api/articles/${article.id}?language=en`)
        .expect(200);
      const listResponse = await request(app.getHttpServer())
        .get("/api/articles?language=en")
        .expect(200);

      expect(detailResponse.body.data).toMatchObject({
        authorName: "deleted user deleted user",
        authorDeleted: true,
      });
      expect(listResponse.body).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: article.id, authorDeleted: true })]),
      );
    });

    it("returns 404 for draft article without draft mode", async () => {
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Draft" });
      const draft = await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        status: "draft",
      });

      await request(app.getHttpServer()).get(`/api/articles/${draft.id}?language=en`).expect(404);
    });

    it("uses base-language fallback for admin and rejects unavailable visitor locale", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "English section" });
      const article = await articleFactory.create({
        articleSectionId: section.id,
        authorId: admin.id,
        title: "English title",
        summary: "English summary",
        content: "<p>English content</p>",
        isPublic: true,
      });

      const adminResponse = await request(app.getHttpServer())
        .get(`/api/articles/${article.id}?language=pl`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(adminResponse.body.data).toMatchObject({
        title: "English title",
        summary: "English summary",
        plainContent: "<p>English content</p>",
      });

      await request(app.getHttpServer()).get(`/api/articles/${article.id}?language=pl`).expect(404);
    });

    it("allows a content creator to read published articles created by another user", async () => {
      const contentCreator = await createContentCreator();
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Published access" });
      const article = await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Published article",
        isPublic: true,
      });
      const cookie = await cookieFor(contentCreator, app);

      const articleResponse = await request(app.getHttpServer())
        .get(`/api/articles/${article.id}?language=en`)
        .set("Cookie", cookie)
        .expect(200);

      expect(articleResponse.body.data.id).toBe(article.id);

      const tocResponse = await request(app.getHttpServer())
        .get("/api/articles/toc?language=en")
        .set("Cookie", cookie)
        .expect(200);

      expect(tocResponse.body.data.sections).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            articles: expect.arrayContaining([expect.objectContaining({ id: article.id })]),
          }),
        ]),
      );
    });

    it("allows an admin to open a published article in draft mode for editing", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "Published edit" });
      const article = await articleFactory.create({
        articleSectionId: section.id,
        authorId: admin.id,
        title: "Published article",
        status: "published",
        isPublic: true,
      });

      const response = await request(app.getHttpServer())
        .get(`/api/articles/${article.id}?language=en&isDraftMode=true`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(response.body.data.id).toBe(article.id);
      expect(response.body.data.title).toBe("Published article");
    });
  });

  describe("GET /api/articles/drafts", () => {
    it("requires authentication", async () => {
      await request(app.getHttpServer()).get("/api/articles/drafts?language=en").expect(401);
    });

    it("returns draft articles for admin", async () => {
      const admin = await createAdmin();
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "Draft section" });

      const draft = await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        status: "draft",
        title: "Draft article",
      });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        status: "published",
        title: "Published article",
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles/drafts?language=en")
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(response.body).toHaveLength(1);
      expect(response.body[0].id).toBe(draft.id);
    });

    it("returns only drafts authored by a content creator", async () => {
      const owner = await createContentCreator();
      const otherAuthor = await createContentCreator();
      const section = await sectionFactory.create({ title: "Draft section" });
      const ownDraft = await articleFactory.create({
        articleSectionId: section.id,
        authorId: owner.id,
        status: "draft",
        title: "Own draft",
      });
      await articleFactory.create({
        articleSectionId: section.id,
        authorId: otherAuthor.id,
        status: "draft",
        title: "Other draft",
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles/drafts?language=en")
        .set("Cookie", await cookieFor(owner, app))
        .expect(200);

      expect(response.body).toHaveLength(1);
      expect(response.body[0].id).toBe(ownDraft.id);
    });
  });

  describe("draft article access for ARTICLE_MANAGE_OWN", () => {
    it("allows the author and rejects a different content creator", async () => {
      const owner = await createContentCreator();
      const otherAuthor = await createContentCreator();
      const section = await sectionFactory.create({ title: "Draft access" });
      const draft = await articleFactory.create({
        articleSectionId: section.id,
        authorId: owner.id,
        status: "draft",
        title: "Owned draft",
      });

      await request(app.getHttpServer())
        .get(`/api/articles/${draft.id}?language=en&isDraftMode=true`)
        .set("Cookie", await cookieFor(owner, app))
        .expect(200);

      await request(app.getHttpServer())
        .get(`/api/articles/${draft.id}?language=en&isDraftMode=true`)
        .set("Cookie", await cookieFor(otherAuthor, app))
        .expect(404);

      const previewBody = {
        articleId: draft.id,
        language: "en",
        content: "<p>Preview</p>",
      };

      await request(app.getHttpServer())
        .post("/api/articles/preview")
        .set("Cookie", await cookieFor(owner, app))
        .send(previewBody)
        .expect(201);

      await request(app.getHttpServer())
        .post("/api/articles/preview")
        .set("Cookie", await cookieFor(otherAuthor, app))
        .send(previewBody)
        .expect(400);
    });

    it("limits draft TOC entries to the current author's drafts", async () => {
      const owner = await createContentCreator();
      const otherAuthor = await createContentCreator();
      const section = await sectionFactory.create({ title: "Draft TOC" });
      await articleFactory.create({
        articleSectionId: section.id,
        authorId: owner.id,
        status: "draft",
        title: "Own TOC draft",
      });
      await articleFactory.create({
        articleSectionId: section.id,
        authorId: otherAuthor.id,
        status: "draft",
        title: "Other TOC draft",
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles/toc?language=en&isDraftMode=true")
        .set("Cookie", await cookieFor(owner, app))
        .expect(200);

      expect(response.body.data.sections).toEqual([
        expect.objectContaining({
          articles: [expect.objectContaining({ title: "Own TOC draft" })],
        }),
      ]);
    });
  });

  describe("PATCH /api/articles/:id", () => {
    it("updates multiple translations and visibility in one request", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "Multilingual" });
      const article = await articleFactory.create({
        articleSectionId: section.id,
        authorId: admin.id,
        status: "published",
        title: "Old English title",
      });
      const cookie = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .patch(`/api/articles/${article.id}`)
        .set("Cookie", cookie)
        .field(
          "translations",
          JSON.stringify([
            {
              language: "en",
              title: "English title",
              summary: "English summary",
              content: "<p>English content</p>",
            },
            {
              language: "pl",
              title: "Polski tytul",
              summary: "Polskie podsumowanie",
              content: "<p>Polska tresc</p>",
            },
          ]),
        )
        .field("isPublic", "false")
        .expect(200);

      const [englishResponse, polishResponse] = await Promise.all([
        request(app.getHttpServer())
          .get(`/api/articles/${article.id}?language=en`)
          .set("Cookie", cookie)
          .expect(200),
        request(app.getHttpServer())
          .get(`/api/articles/${article.id}?language=pl`)
          .set("Cookie", cookie)
          .expect(200),
      ]);

      expect(englishResponse.body.data).toMatchObject({
        title: "English title",
        summary: "English summary",
        content: '<p data-block-index="0">English content</p>',
        status: "published",
        isPublic: false,
      });
      expect(polishResponse.body.data).toMatchObject({
        title: "Polski tytul",
        summary: "Polskie podsumowanie",
        content: '<p data-block-index="0">Polska tresc</p>',
        status: "published",
        isPublic: false,
      });
      expect(polishResponse.body.data.availableLocales).toEqual(
        expect.arrayContaining(["en", "pl"]),
      );
    });
  });

  describe("POST /api/articles/section", () => {
    it("creates section for admin", async () => {
      const admin = await createAdmin();

      const cookie = await cookieFor(admin, app);

      const response = await request(app.getHttpServer())
        .post("/api/articles/section")
        .set("Cookie", cookie)
        .send({ language: "en" })
        .expect(201);

      expect(response.body.data.id).toBeDefined();
    });

    it("rejects non-admin", async () => {
      const user = await userFactory
        .withCredentials({ password })
        .withUserSettings(db)
        .create({ role: SYSTEM_ROLE_SLUGS.STUDENT });

      await request(app.getHttpServer())
        .post("/api/articles/section")
        .set("Cookie", await cookieFor(user, app))
        .send({ language: "en" })
        .expect(403);
    });
  });

  describe("GET /api/articles/section/:id", () => {
    it("requires authentication", async () => {
      const section = await sectionFactory.create({ title: "Restricted" });

      await request(app.getHttpServer())
        .get(`/api/articles/section/${section.id}?language=en`)
        .expect(401);
    });

    it("returns section details for admin", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "Details" });

      const response = await request(app.getHttpServer())
        .get(`/api/articles/section/${section.id}?language=en`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(response.body.data.id).toBe(section.id);
      expect(response.body.data.title).toBe("Details");
      expect(response.body.data.assignedArticlesCount).toBe(0);
    });
  });

  describe("PATCH /api/articles/section/:id", () => {
    it("updates multiple section translations for admin", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "Old title" });
      const cookie = await cookieFor(admin, app);

      const response = await request(app.getHttpServer())
        .patch(`/api/articles/section/${section.id}`)
        .set("Cookie", cookie)
        .send({
          translations: [
            { language: "en", title: "New title" },
            { language: "pl", title: "Nowy tytul" },
          ],
        })
        .expect(200);

      expect(response.body.data.id).toBe(section.id);
      expect(response.body.data.title).toBe("New title");

      const polishResponse = await request(app.getHttpServer())
        .get(`/api/articles/section/${section.id}?language=pl`)
        .set("Cookie", cookie)
        .expect(200);

      expect(polishResponse.body.data.title).toBe("Nowy tytul");
      expect(polishResponse.body.data.availableLocales).toEqual(
        expect.arrayContaining(["en", "pl"]),
      );
    });
  });

  describe("POST /api/articles/section/:id/language", () => {
    it("adds and removes language for section", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "Localized" });
      const cookie = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post(`/api/articles/section/${section.id}/language`)
        .set("Cookie", cookie)
        .send({ language: "pl" })
        .expect(201);

      const afterAdd = await request(app.getHttpServer())
        .get(`/api/articles/section/${section.id}?language=en`)
        .set("Cookie", cookie)
        .expect(200);

      expect(afterAdd.body.data.availableLocales).toEqual(expect.arrayContaining(["en", "pl"]));

      await request(app.getHttpServer())
        .delete(`/api/articles/section/${section.id}/language?language=pl`)
        .set("Cookie", cookie)
        .expect(200);

      const afterRemove = await request(app.getHttpServer())
        .get(`/api/articles/section/${section.id}?language=en`)
        .set("Cookie", cookie)
        .expect(200);

      expect(afterRemove.body.data.availableLocales).toEqual(["en"]);
    });
  });

  describe("GET /api/articles/toc", () => {
    it("uses base-language fallback for admin and strict locale filtering for visitors", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create({ title: "English section" });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: admin.id,
        title: "English entry",
        status: "published",
        isPublic: true,
      });

      const adminResponse = await request(app.getHttpServer())
        .get("/api/articles/toc?language=pl")
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(adminResponse.body.data.sections[0]).toMatchObject({
        title: "English section",
        articles: [expect.objectContaining({ title: "English entry" })],
      });

      const visitorResponse = await request(app.getHttpServer())
        .get("/api/articles/toc?language=pl")
        .expect(200);

      expect(visitorResponse.body.data.sections).toEqual([]);
    });

    it("returns sections with article items", async () => {
      const author = await userFactory.create();
      const section = await sectionFactory.create({ title: "TOC" });

      await articleFactory.create({
        articleSectionId: section.id,
        authorId: author.id,
        title: "Article A",
      });

      const response = await request(app.getHttpServer())
        .get("/api/articles/toc?language=en")
        .expect(200);

      expect(response.body.data.sections.length).toBe(1);
      expect(response.body.data.sections[0].articles[0].title).toBe("Article A");
    });
  });
  describe("DELETE /api/articles/section/:id", () => {
    it("refuses to delete a section that still holds a private article", async () => {
      const admin = await createAdmin();
      const section = await sectionFactory.create();
      const privateArticle = await articleFactory.create({
        articleSectionId: section.id,
        authorId: admin.id,
        isPublic: false,
      });

      await request(app.getHttpServer())
        .delete(`/api/articles/section/${section.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(400);

      const remainingArticles = await db
        .select({ id: articles.id })
        .from(articles)
        .where(eq(articles.id, privateArticle.id));
      expect(remainingArticles).toEqual([{ id: privateArticle.id }]);
    });
  });

  describe("editing access", () => {
    it("answers not found when a content creator edits an article that does not exist", async () => {
      const creator = await createContentCreator();

      await request(app.getHttpServer())
        .patch(`/api/articles/${faker.string.uuid()}`)
        .set("Cookie", await cookieFor(creator, app))
        .field("translations", JSON.stringify([{ language: "en", title: "Title" }]))
        .expect(404);
    });
  });

  describe("with the articles feature turned off", () => {
    const requestFeatureGuardedEndpoint = (
      endpoint: FeatureGuardedEndpoint,
      articleId: UUIDType,
      cookie: Awaited<ReturnType<typeof cookieFor>>,
    ) =>
      match(endpoint)
        .with(FEATURE_GUARDED_ENDPOINTS.DRAFTS, () =>
          request(app.getHttpServer())
            .get("/api/articles/drafts?language=en")
            .set("Cookie", cookie),
        )
        .with(FEATURE_GUARDED_ENDPOINTS.ADD_LANGUAGE, () =>
          request(app.getHttpServer())
            .post(`/api/articles/article/${articleId}`)
            .set("Cookie", cookie)
            .send({ language: "pl" }),
        )
        .with(FEATURE_GUARDED_ENDPOINTS.PREVIEW, () =>
          request(app.getHttpServer())
            .post("/api/articles/preview")
            .set("Cookie", cookie)
            .send({ articleId, language: "en", content: "<p>Preview</p>" }),
        )
        .with(FEATURE_GUARDED_ENDPOINTS.UPLOAD, () =>
          request(app.getHttpServer())
            .post(`/api/articles/${articleId}/upload`)
            .set("Cookie", cookie)
            .field("language", "en")
            .field("title", "Guide")
            .field("description", "")
            .attach("file", PDF_FILE, { filename: "guide.pdf", contentType: "application/pdf" }),
        )
        .exhaustive();

    it.each(FEATURE_GUARDED_ENDPOINT_CASES)(
      "rejects $endpoint for the author",
      async ({ endpoint }) => {
        const creator = await createContentCreator();
        const article = await articleFactory.create({ authorId: creator.id });
        const cookie = await cookieFor(creator, app);
        await updateGlobalSettings({ articlesEnabled: false });

        const response = await requestFeatureGuardedEndpoint(endpoint, article.id, cookie);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: 400,
          message: "common.toast.noAccess",
        });
      },
    );
  });

  describe("GET /api/articles/articles-resource/:resourceId", () => {
    it("streams a private article's attachment to a student who can read the article", async () => {
      const author = await createContentCreator();
      const privateArticle = await articleFactory.create({ authorId: author.id, isPublic: false });
      const attachment = await arrangeAttachment(privateArticle.id);
      const studentCookie = await cookieFor(await createStudent(), app);

      await request(app.getHttpServer())
        .get(`/api/articles/${privateArticle.id}?language=en`)
        .set("Cookie", studentCookie)
        .expect(200);
      await request(app.getHttpServer())
        .get(`/api/articles/articles-resource/${attachment.id}`)
        .set("Cookie", studentCookie)
        .expect(200);
    });

    it("hides another author's draft attachment from a content creator", async () => {
      const author = await createContentCreator();
      const draft = await articleFactory.create({ authorId: author.id, status: "draft" });
      const attachment = await arrangeAttachment(draft.id);
      const otherCreatorCookie = await cookieFor(await createContentCreator(), app);

      await request(app.getHttpServer())
        .get(`/api/articles/${draft.id}?language=en&isDraftMode=true`)
        .set("Cookie", otherCreatorCookie)
        .expect(404);
      await request(app.getHttpServer())
        .get(`/api/articles/articles-resource/${attachment.id}`)
        .set("Cookie", otherCreatorCookie)
        .expect(404);
    });
  });

  describe("cover replacement", () => {
    it("keeps the previous cover when storing the new one fails", async () => {
      const admin = await createAdmin();
      const article = await articleFactory.create({ authorId: admin.id });
      const previousCover = await arrangeCover(article.id);
      s3ServiceDouble.uploadFile.mockRejectedValue(new Error("Storage unavailable"));

      const response = await request(app.getHttpServer())
        .patch(`/api/articles/${article.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .field("translations", "[]")
        .attach("cover.en", PNG_FILE, { filename: "cover.png", contentType: "image/png" });

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(await findActiveCoverIds(article.id)).toEqual([previousCover.id]);
    });
  });
});
