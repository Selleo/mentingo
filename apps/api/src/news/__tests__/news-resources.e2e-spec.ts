import { Readable } from "node:stream";

import { faker } from "@faker-js/faker";
import { NEWS_STATUS, SUPPORTED_LANGUAGES } from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { S3Service } from "src/s3/s3.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { NEWS_TABLES, PDF_FILE, PNG_FILE, createNewsHelpers } from "../../../test/helpers/news";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";

import {
  RESOURCE_ACCESS_CASES,
  RESOURCE_ACCESS_OUTCOMES,
  RESOURCE_OWNERS,
  RESOURCE_REQUESTERS,
  type ResourceOwner,
  type ResourceRequester,
} from "./news-resources.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { UpdateNewsTranslation } from "src/news/schemas/updateNews.schema";

const s3ServiceMock = {
  copyFile: jest.fn(),
  deleteFile: jest.fn(),
  getFileBuffer: jest.fn(),
  getFileContentType: jest.fn(),
  getFileExists: jest.fn(),
  getFileStream: jest.fn(),
  getSignedUrl: jest.fn(),
  isConfigured: jest.fn(),
  listFileKeysByPrefix: jest.fn(),
  uploadFile: jest.fn(),
};

const STORAGE_URL = "https://storage.example.com";

describe("News resources (e2e)", () => {
  let app: INestApplication;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createNewsHelpers>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [{ provide: S3Service, useValue: s3ServiceMock }],
    });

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

    Object.values(s3ServiceMock).forEach((mock) => mock.mockReset());
    s3ServiceMock.isConfigured.mockReturnValue(true);
    s3ServiceMock.getFileExists.mockResolvedValue(true);
    s3ServiceMock.uploadFile.mockResolvedValue(undefined);
    s3ServiceMock.getSignedUrl.mockImplementation(async (key: string) => `${STORAGE_URL}/${key}`);
    s3ServiceMock.getFileStream.mockImplementation(async () => ({
      stream: Readable.from(Buffer.from("news-file")),
      contentType: "application/pdf",
    }));
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, NEWS_TABLES);
  });

  const arrangeNewsOwnedBy = (owner: ResourceOwner, authorId: UUIDType) =>
    match(owner)
      .with(RESOURCE_OWNERS.PUBLIC_PUBLISHED_NEWS, () => helpers.arrangeNews({ authorId }))
      .with(RESOURCE_OWNERS.PRIVATE_PUBLISHED_NEWS, () =>
        helpers.arrangeNews({ authorId, isPublic: false }),
      )
      .with(RESOURCE_OWNERS.DRAFT_NEWS, () =>
        helpers.arrangeNews({ authorId, status: NEWS_STATUS.DRAFT }),
      )
      .with(RESOURCE_OWNERS.ARCHIVED_NEWS, () => helpers.arrangeNews({ authorId, archived: true }))
      .with(RESOURCE_OWNERS.NO_NEWS, () => Promise.resolve(null))
      .exhaustive();

  const arrangeRequesterCookie = (
    requester: ResourceRequester,
    author: Awaited<ReturnType<typeof helpers.arrangeContentCreator>>,
  ) =>
    match(requester)
      .with(RESOURCE_REQUESTERS.VISITOR, () => Promise.resolve(undefined))
      .with(RESOURCE_REQUESTERS.STUDENT, async () => cookieFor(await helpers.arrangeStudent(), app))
      .with(RESOURCE_REQUESTERS.OTHER_CREATOR, async () =>
        cookieFor(await helpers.arrangeContentCreator(), app),
      )
      .with(RESOURCE_REQUESTERS.AUTHOR, () => cookieFor(author, app))
      .with(RESOURCE_REQUESTERS.ADMIN, async () => cookieFor(await helpers.arrangeAdmin(), app))
      .exhaustive();

  const getNewsAs = (newsId: UUIDType, cookie: string, language: SupportedLanguages = "en") =>
    request(app.getHttpServer())
      .get(`/api/news/${newsId}?language=${language}`)
      .set("Cookie", cookie)
      .expect(200);

  describe("streaming a news resource", () => {
    it.each(RESOURCE_ACCESS_CASES)(
      "$requester $outcome for a resource of $owner",
      async ({ requester, owner, outcome }) => {
        const author = await helpers.arrangeContentCreator();
        const ownerNews = await arrangeNewsOwnedBy(owner, author.id);
        const resource = await helpers.arrangeAttachment(ownerNews?.id ?? null);
        const cookie = await arrangeRequesterCookie(requester, author);

        const pendingRequest = request(app.getHttpServer()).get(
          `/api/news/news-resource/${resource.id}`,
        );
        const response = await (cookie ? pendingRequest.set("Cookie", cookie) : pendingRequest);

        const streamedKeys = s3ServiceMock.getFileStream.mock.calls.map(([key]) => key);

        match(outcome)
          .with(RESOURCE_ACCESS_OUTCOMES.STREAMED, () => {
            expect(response.status).toBe(200);
            expect(streamedKeys).toContain(resource.reference);
          })
          .with(RESOURCE_ACCESS_OUTCOMES.NOT_FOUND, () => {
            expect(response.status).toBe(404);
            expect(streamedKeys).not.toContain(resource.reference);
          })
          .exhaustive();
      },
    );

    it("answers not found for an archived resource", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });
      const resource = await helpers.arrangeAttachment(publishedNews.id, { archived: true });

      await request(app.getHttpServer())
        .get(`/api/news/news-resource/${resource.id}`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(404);
    });
  });

  describe("attaching files to news content", () => {
    const uploadPdf = (newsId: UUIDType, cookie: string, language: SupportedLanguages) =>
      request(app.getHttpServer())
        .post(`/api/news/${newsId}/upload`)
        .set("Cookie", cookie)
        .field("language", language)
        .field("title", "Guide")
        .field("description", "Reading guide")
        .attach("file", PDF_FILE, { filename: "guide.pdf", contentType: "application/pdf" });

    const updateContent = (newsId: UUIDType, cookie: string, content: string) =>
      request(app.getHttpServer())
        .patch(`/api/news/${newsId}`)
        .set("Cookie", cookie)
        .field("translations", JSON.stringify([{ language: "en", content }]))
        .expect(200);

    const linkTo = (resourceId: UUIDType, label: string) =>
      `<p><a href="/api/news/news-resource/${resourceId}">${label}</a></p>`;

    it("lists an uploaded file as an attachment once the content links to it", async () => {
      const author = await helpers.arrangeContentCreator();
      const cookie = await cookieFor(author, app);
      const draft = await helpers.arrangeNews({ authorId: author.id, status: NEWS_STATUS.DRAFT });

      const upload = await uploadPdf(draft.id, cookie, "en").expect(201);
      const { resourceId } = upload.body.data;
      await updateContent(draft.id, cookie, linkTo(resourceId, "Guide"));

      const response = await getNewsAs(draft.id, cookie);

      expect(response.body.data.resources).toMatchObject({
        attachments: [{ id: resourceId, title: "Guide", fileName: "guide.pdf" }],
        images: [],
        videos: [],
      });
    });

    it("stops listing an attachment once the content no longer links to it", async () => {
      const author = await helpers.arrangeContentCreator();
      const cookie = await cookieFor(author, app);
      const draft = await helpers.arrangeNews({ authorId: author.id, status: NEWS_STATUS.DRAFT });
      const upload = await uploadPdf(draft.id, cookie, "en").expect(201);
      await updateContent(draft.id, cookie, linkTo(upload.body.data.resourceId, "Guide"));

      await updateContent(draft.id, cookie, "<p>No attachments</p>");

      const response = await getNewsAs(draft.id, cookie);
      expect(response.body.data.resources.attachments).toEqual([]);
    });

    it("rejects an upload in a language the news does not have", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });

      const response = await uploadPdf(publishedNews.id, await cookieFor(admin, app), "pl").expect(
        400,
      );

      expect(response.body.message).toBe("adminNewsView.toast.invalidLanguageError");
    });

    it("accepts an upload with an empty description, as upload grants send it", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });

      const response = await request(app.getHttpServer())
        .post(`/api/news/${publishedNews.id}/upload`)
        .set("Cookie", await cookieFor(admin, app))
        .field("language", "en")
        .field("title", "Guide")
        .field("description", "")
        .attach("file", PDF_FILE, { filename: "guide.pdf", contentType: "application/pdf" })
        .expect(201);

      expect(response.body.data.resourceId).toEqual(expect.any(String));
    });

    it("rejects an upload with an unsupported visibility", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });

      await request(app.getHttpServer())
        .post(`/api/news/${publishedNews.id}/upload`)
        .set("Cookie", await cookieFor(admin, app))
        .field("language", "en")
        .field("title", "Guide")
        .field("description", "Reading guide")
        .field("visibility", "hidden")
        .attach("file", PDF_FILE, { filename: "guide.pdf", contentType: "application/pdf" })
        .expect(400);

      expect(s3ServiceMock.uploadFile).not.toHaveBeenCalled();
    });

    it("hides news from a content creator uploading to another author's post", async () => {
      const author = await helpers.arrangeContentCreator();
      const otherCreator = await helpers.arrangeContentCreator();
      const publishedNews = await helpers.arrangeNews({ authorId: author.id });

      await uploadPdf(publishedNews.id, await cookieFor(otherCreator, app), "en").expect(404);
    });

    it("renders a linked image inline in news details and in the preview", async () => {
      const admin = await helpers.arrangeAdmin();
      const cookie = await cookieFor(admin, app);
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });
      const image = await helpers.arrangeAttachment(publishedNews.id, {
        title: { [SUPPORTED_LANGUAGES.EN]: "Diagram" },
        reference: `news/${faker.string.uuid()}.png`,
        contentType: "image/png",
      });
      const content = linkTo(image.id, "Diagram");
      await updateContent(publishedNews.id, cookie, content);

      const details = await getNewsAs(publishedNews.id, cookie);
      const preview = await request(app.getHttpServer())
        .post("/api/news/preview")
        .set("Cookie", cookie)
        .send({ newsId: publishedNews.id, language: "en", content })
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
      newsId: UUIDType,
      cookie: string,
      language: SupportedLanguages,
      translations: UpdateNewsTranslation[] = [],
    ) =>
      request(app.getHttpServer())
        .patch(`/api/news/${newsId}`)
        .set("Cookie", cookie)
        .field("translations", JSON.stringify(translations))
        .attach(`cover.${language}`, PNG_FILE, { filename: "cover.png", contentType: "image/png" });

    it("shows the cover of the requested language on the news list", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });
      const cover = await helpers.arrangeCover(publishedNews.id, "en");

      const response = await request(app.getHttpServer()).get("/api/news?language=en").expect(200);

      expect(response.body.data).toEqual([
        expect.objectContaining({
          id: publishedNews.id,
          resources: expect.objectContaining({
            coverImage: expect.objectContaining({ id: cover.id }),
          }),
        }),
      ]);
    });

    it("falls back to the base-language cover for managers but not for readers", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({
        authorId: admin.id,
        availableLocales: ["en", "pl"],
      });
      const cover = await helpers.arrangeCover(publishedNews.id, "en");
      const adminCookie = await cookieFor(admin, app);

      const readerList = await request(app.getHttpServer())
        .get("/api/news?language=pl")
        .expect(200);
      const managerList = await request(app.getHttpServer())
        .get("/api/news?language=pl")
        .set("Cookie", adminCookie)
        .expect(200);
      const managerDetails = await getNewsAs(publishedNews.id, adminCookie, "pl");

      expect(readerList.body.data[0].resources.coverImage).toBeUndefined();
      expect(managerList.body.data[0].resources.coverImage).toMatchObject({ id: cover.id });
      expect(managerDetails.body.data.resources.coverImage).toMatchObject({ id: cover.id });
    });

    it("replaces the previous cover of a language when a new one is uploaded", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });
      const previousCover = await helpers.arrangeCover(publishedNews.id, "en");

      await uploadCover(publishedNews.id, await cookieFor(admin, app), "en").expect(200);

      const activeCoverIds = await helpers.findActiveCoverIds(publishedNews.id);
      expect(activeCoverIds).toHaveLength(1);
      expect(activeCoverIds).not.toContain(previousCover.id);
    });

    it("keeps the previous cover when uploading the new one fails", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });
      const previousCover = await helpers.arrangeCover(publishedNews.id, "en");
      s3ServiceMock.uploadFile.mockRejectedValue(new Error("Storage unavailable"));

      const response = await uploadCover(publishedNews.id, await cookieFor(admin, app), "en");

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(await helpers.findActiveCoverIds(publishedNews.id)).toEqual([previousCover.id]);
    });

    it("accepts a cover for a language added in the same update", async () => {
      const admin = await helpers.arrangeAdmin();
      const cookie = await cookieFor(admin, app);
      const draft = await helpers.arrangeNews({ authorId: admin.id, status: NEWS_STATUS.DRAFT });

      await uploadCover(draft.id, cookie, "pl", [{ language: "pl", title: "Polski tytul" }]).expect(
        200,
      );

      const response = await getNewsAs(draft.id, cookie, "pl");
      expect(response.body.data.availableLocales).toEqual(["en", "pl"]);
      expect(response.body.data.resources.coverImage).toBeDefined();
    });

    it("rejects a cover for a language the news does not have", async () => {
      const admin = await helpers.arrangeAdmin();
      const publishedNews = await helpers.arrangeNews({ authorId: admin.id });

      const response = await uploadCover(
        publishedNews.id,
        await cookieFor(admin, app),
        "pl",
      ).expect(400);

      expect(response.body.message).toBe("adminNewsView.toast.invalidLanguageError");
      expect(await helpers.findActiveCoverIds(publishedNews.id)).toEqual([]);
    });
  });

  it("marks an uploaded video saved without a source type as internal", async () => {
    const admin = await helpers.arrangeAdmin();
    const videoId = faker.string.uuid();
    const newsItem = await helpers.arrangeNews({
      authorId: admin.id,
      content: `<div data-node-type="video" data-src="/api/news/news-resource/${videoId}"></div>`,
    });
    await helpers.arrangeAttachment(newsItem.id, {
      id: videoId,
      reference: `bunny-${faker.string.uuid()}`,
      contentType: "video/mp4",
    });

    const response = await request(app.getHttpServer())
      .get(`/api/news/${newsItem.id}?language=en`)
      .set("Cookie", await cookieFor(admin, app))
      .expect(200);

    expect(response.body.data.content).toContain('data-source-type="internal"');
    expect(response.body.data.content).toContain('data-provider="bunny"');
  });
});
