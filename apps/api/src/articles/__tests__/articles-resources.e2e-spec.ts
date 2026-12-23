import { faker } from "@faker-js/faker";
import { ARTICLE_STATUS, SUPPORTED_LANGUAGES } from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { createArticlesE2EContext, type ArticleHelpers } from "../../../test/helpers/articles";
import { PDF_FILE, PNG_FILE } from "../../../test/helpers/news";
import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  COVER_REJECTION_CASES,
  RESOURCE_ACCESS_CASES,
  RESOURCE_ACCESS_OUTCOMES,
  RESOURCE_OWNERS,
  RESOURCE_REQUESTERS,
  type ResourceOwner,
  type ResourceRequester,
} from "./articles-resources.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { INestApplication } from "@nestjs/common";
import type { SupportedLanguages } from "@repo/shared";
import type { UpdateArticleTranslation } from "src/articles/schemas/updateArticle.schema";
import type { DatabasePg, UUIDType } from "src/common";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const STORAGE_URL = "https://storage.example.test";

const s3ServiceDouble = createS3ServiceDouble();

describe("Article resources (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ArticleHelpers;
  let defaultTenantId: UUIDType;

  beforeAll(async () => {
    ({ app, db, dbAdmin, helpers, defaultTenantId } = await createArticlesE2EContext({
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

  const arrangeArticleOwnedBy = (owner: ResourceOwner, authorId: UUIDType) =>
    match(owner)
      .with(RESOURCE_OWNERS.PUBLIC_PUBLISHED_ARTICLE, () => helpers.arrangeArticle({ authorId }))
      .with(RESOURCE_OWNERS.PRIVATE_PUBLISHED_ARTICLE, () =>
        helpers.arrangeArticle({ authorId, isPublic: false }),
      )
      .with(RESOURCE_OWNERS.DRAFT_ARTICLE, () =>
        helpers.arrangeArticle({ authorId, status: ARTICLE_STATUS.DRAFT }),
      )
      .with(RESOURCE_OWNERS.NO_ARTICLE, () => Promise.resolve(null))
      .exhaustive();

  const arrangeRequesterCookie = (requester: ResourceRequester, author: UserWithCredentials) =>
    match(requester)
      .with(RESOURCE_REQUESTERS.VISITOR, () => Promise.resolve(undefined))
      .with(RESOURCE_REQUESTERS.STUDENT, async () => cookieFor(await helpers.arrangeStudent(), app))
      .with(RESOURCE_REQUESTERS.OTHER_CREATOR, async () =>
        cookieFor(await helpers.arrangeContentCreator(), app),
      )
      .with(RESOURCE_REQUESTERS.AUTHOR, () => cookieFor(author, app))
      .with(RESOURCE_REQUESTERS.ADMIN, async () => cookieFor(await helpers.arrangeAdmin(), app))
      .exhaustive();

  const getArticleAs = (articleId: UUIDType, cookie: string, language: SupportedLanguages = "en") =>
    request(app.getHttpServer())
      .get(`/api/articles/${articleId}?language=${language}`)
      .set("Cookie", cookie)
      .expect(200);

  const streamedKeys = () => s3ServiceDouble.getFileStream.mock.calls.map(([key]) => key);

  describe("streaming an article resource", () => {
    it.each(RESOURCE_ACCESS_CASES)(
      "$requester $outcome for a resource of $owner",
      async ({ requester, owner, outcome }) => {
        const author = await helpers.arrangeContentCreator();
        const ownerArticle = await arrangeArticleOwnedBy(owner, author.id);
        const resource = await helpers.arrangeAttachment(ownerArticle?.id ?? null);
        const cookie = await arrangeRequesterCookie(requester, author);

        const pendingRequest = request(app.getHttpServer()).get(
          `/api/articles/articles-resource/${resource.id}`,
        );
        const response = await (cookie ? pendingRequest.set("Cookie", cookie) : pendingRequest);

        match(outcome)
          .with(RESOURCE_ACCESS_OUTCOMES.STREAMED, () => {
            expect(response.status).toBe(200);
            expect(response.body).toEqual(PDF_FILE);
            expect(streamedKeys()).toContain(resource.reference);
          })
          .with(RESOURCE_ACCESS_OUTCOMES.NOT_FOUND, () => {
            expect(response.status).toBe(404);
            expect(streamedKeys()).not.toContain(resource.reference);
          })
          .exhaustive();
      },
    );

    it("answers not found for an archived resource", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await helpers.arrangeArticle({ authorId: admin.id });
      const resource = await helpers.arrangeAttachment(article.id, { archived: true });

      const response = await request(app.getHttpServer())
        .get(`/api/articles/articles-resource/${resource.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(404);

      expect(response.body.message).toBe("articlesView.resourceNotFound");
    });
  });

  describe("attaching files to article content", () => {
    const uploadPdf = (articleId: UUIDType, cookie: string) =>
      request(app.getHttpServer())
        .post(`/api/articles/${articleId}/upload`)
        .set("Cookie", cookie)
        .field("language", "en")
        .field("title", "Guide")
        .field("description", "Reading guide")
        .attach("file", PDF_FILE, { filename: "guide.pdf", contentType: "application/pdf" });

    const updateContent = (articleId: UUIDType, cookie: string, content: string) =>
      request(app.getHttpServer())
        .patch(`/api/articles/${articleId}`)
        .set("Cookie", cookie)
        .field("translations", JSON.stringify([{ language: "en", content }]))
        .expect(200);

    const linkTo = (resourceId: UUIDType, label: string) =>
      `<p><a href="/api/articles/articles-resource/${resourceId}">${label}</a></p>`;

    it("stores an uploaded file in the monthly articles folder", async () => {
      const author = await helpers.arrangeContentCreator();
      const article = await helpers.arrangeArticle({ authorId: author.id });

      const upload = await uploadPdf(article.id, await cookieFor(author, app)).expect(201);
      const { resourceId } = upload.body.data;

      const now = new Date();
      const [[, storageKey]] = s3ServiceDouble.uploadFile.mock.calls;
      expect(storageKey).toMatch(
        new RegExp(`^${defaultTenantId}/articles/${now.getFullYear()}/${now.getMonth() + 1}/`),
      );
      expect(await helpers.findResource(resourceId)).toMatchObject({
        reference: storageKey,
        contentType: "application/pdf",
        title: { en: "Guide" },
        description: { en: "Reading guide" },
        uploadedBy: author.id,
        archived: false,
      });
    });

    it("lists an uploaded file as an attachment once the content links to it", async () => {
      const author = await helpers.arrangeContentCreator();
      const cookie = await cookieFor(author, app);
      const article = await helpers.arrangeArticle({ authorId: author.id });

      const upload = await uploadPdf(article.id, cookie).expect(201);
      const { resourceId } = upload.body.data;
      await updateContent(article.id, cookie, linkTo(resourceId, "Guide"));

      const response = await getArticleAs(article.id, cookie);

      expect(response.body.data.resources).toMatchObject({
        attachments: [{ id: resourceId, title: "Guide", fileName: "guide.pdf" }],
        images: [],
        videos: [],
      });
    });

    it("rejects a file type articles do not accept", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await helpers.arrangeArticle({ authorId: admin.id });

      await request(app.getHttpServer())
        .post(`/api/articles/${article.id}/upload`)
        .set("Cookie", await cookieFor(admin, app))
        .field("language", "en")
        .field("title", "Notes")
        .field("description", "")
        .attach("file", Buffer.from("plain notes"), {
          filename: "notes.txt",
          contentType: "text/plain",
        })
        .expect(400);

      expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
    });

    it("renders a linked image inline in article details and in the preview", async () => {
      const admin = await helpers.arrangeAdmin();
      const cookie = await cookieFor(admin, app);
      const article = await helpers.arrangeArticle({ authorId: admin.id });
      const image = await helpers.arrangeAttachment(article.id, {
        title: { [SUPPORTED_LANGUAGES.EN]: "Diagram" },
        reference: `articles/${faker.string.uuid()}.png`,
        contentType: "image/png",
      });
      const content = linkTo(image.id, "Diagram");
      await updateContent(article.id, cookie, content);

      const details = await getArticleAs(article.id, cookie);
      const preview = await request(app.getHttpServer())
        .post("/api/articles/preview")
        .set("Cookie", cookie)
        .send({ articleId: article.id, language: "en", content })
        .expect(201);

      const inlineImage = `<img src="${STORAGE_URL}/${image.reference}" alt="Diagram">`;
      expect(details.body.data.content).toContain(inlineImage);
      expect(details.body.data.plainContent).not.toContain("<img");
      expect(details.body.data.resources.images).toEqual([
        expect.objectContaining({ id: image.id, title: "Diagram" }),
      ]);
      expect(preview.body.data.parsedContent).toContain(inlineImage);
    });
  });

  describe("cover images", () => {
    const uploadCover = (
      articleId: UUIDType,
      cookie: string,
      fieldName: string,
      translations: UpdateArticleTranslation[] = [],
    ) =>
      request(app.getHttpServer())
        .patch(`/api/articles/${articleId}`)
        .set("Cookie", cookie)
        .field("translations", JSON.stringify(translations))
        .attach(fieldName, PNG_FILE, { filename: "cover.png", contentType: "image/png" });

    it("shows an uploaded cover in the article details", async () => {
      const admin = await helpers.arrangeAdmin();
      const cookie = await cookieFor(admin, app);
      const article = await helpers.arrangeArticle({ authorId: admin.id });

      await uploadCover(article.id, cookie, "cover.en").expect(200);

      const [coverId] = await helpers.findActiveCoverIds(article.id);
      const response = await getArticleAs(article.id, cookie);
      expect(response.body.data.resources.coverImage).toMatchObject({
        id: coverId,
        contentType: "image/webp",
        title: "cover.png",
        fileName: "cover.png",
      });
    });

    it("replaces the previous cover of a language when a new one is uploaded", async () => {
      const admin = await helpers.arrangeAdmin();
      const article = await helpers.arrangeArticle({ authorId: admin.id });
      const previousCover = await helpers.arrangeCover(article.id, "en");

      await uploadCover(article.id, await cookieFor(admin, app), "cover.en").expect(200);

      const activeCoverIds = await helpers.findActiveCoverIds(article.id);
      expect(activeCoverIds).toHaveLength(1);
      expect(activeCoverIds).not.toContain(previousCover.id);
      expect(await helpers.findResource(previousCover.id)).toMatchObject({ archived: true });
    });

    it("accepts a cover for a language added in the same update", async () => {
      const admin = await helpers.arrangeAdmin();
      const cookie = await cookieFor(admin, app);
      const article = await helpers.arrangeArticle({ authorId: admin.id });

      await uploadCover(article.id, cookie, "cover.pl", [
        { language: "pl", title: "Polski tytul" },
      ]).expect(200);

      const response = await getArticleAs(article.id, cookie, "pl");
      expect(response.body.data).toMatchObject({
        title: "Polski tytul",
        availableLocales: ["en", "pl"],
        resources: { coverImage: expect.objectContaining({ fileName: "cover.png" }) },
      });
    });

    it("falls back to the base-language cover for a translation without one", async () => {
      const author = await helpers.arrangeContentCreator();
      const section = await helpers.arrangeTranslatedSection({ en: "Guides", pl: "Poradniki" });
      const article = await helpers.arrangeTranslatedArticle(
        { authorId: author.id, articleSectionId: section.id },
        { en: { title: "English" }, pl: { title: "Polski" } },
      );
      const englishCover = await helpers.arrangeCover(article.id, "en");

      const response = await request(app.getHttpServer())
        .get(`/api/articles/${article.id}?language=pl`)
        .expect(200);

      expect(response.body.data.resources.coverImage).toMatchObject({ id: englishCover.id });
    });

    it.each(COVER_REJECTION_CASES)("rejects a cover for $cover", async ({ fieldName }) => {
      const admin = await helpers.arrangeAdmin();
      const article = await helpers.arrangeArticle({ authorId: admin.id });

      const response = await uploadCover(article.id, await cookieFor(admin, app), fieldName).expect(
        400,
      );

      expect(response.body.message).toBe("adminArticleView.toast.updateError");
      expect(await helpers.findActiveCoverIds(article.id)).toEqual([]);
      expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
    });
  });

  it("marks an uploaded video saved without a source type as internal", async () => {
    const admin = await helpers.arrangeAdmin();
    const videoId = faker.string.uuid();
    const articleItem = await helpers.arrangeArticle({
      authorId: admin.id,
      content: `<div data-node-type="video" data-src="/api/articles/articles-resource/${videoId}"></div>`,
    });
    await helpers.arrangeAttachment(articleItem.id, {
      id: videoId,
      reference: `bunny-${faker.string.uuid()}`,
      contentType: "video/mp4",
    });

    const response = await request(app.getHttpServer())
      .get(`/api/articles/${articleItem.id}?language=en`)
      .set("Cookie", await cookieFor(admin, app))
      .expect(200);

    expect(response.body.data.content).toContain('data-source-type="internal"');
    expect(response.body.data.content).toContain('data-provider="bunny"');
  });
});
