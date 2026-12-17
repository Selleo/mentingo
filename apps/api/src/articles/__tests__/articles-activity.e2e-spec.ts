import { ACTIVITY_LOG_ACTION_TYPES, ACTIVITY_LOG_RESOURCE_TYPES } from "@repo/shared";
import { asc, inArray } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { activityLogs } from "src/storage/schema";

import { createArticlesE2EContext, type ArticleHelpers } from "../../../test/helpers/articles";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { waitForOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  ARTICLE_CHANGES,
  ARTICLE_CHANGE_EVENT_CASES,
  UNRECORDED_CHANGES,
  UNRECORDED_CHANGE_CASES,
  type ArticleChange,
  type UnrecordedChange,
} from "./articles-activity.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

describe("Article activity (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ArticleHelpers;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let tenantDb: DatabasePg;

  beforeAll(async () => {
    ({ app, db, dbAdmin, helpers, runInTenant, tenantDb } = await createArticlesE2EContext({
      enableActivityLogs: true,
    }));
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

  const arrangeAdminWithContent = async () => {
    const admin = await helpers.arrangeAdmin();
    const cookie = await cookieFor(admin, app);
    const emptySection = await helpers.arrangeTranslatedSection({ en: "Guides", pl: "Poradniki" });
    const article = await helpers.arrangeTranslatedArticle(
      { authorId: admin.id },
      { en: { title: "Original title" }, pl: { title: "Oryginalny tytul" } },
    );

    return { admin, cookie, emptySection, article };
  };

  const server = () => request(app.getHttpServer());

  /** Makes the change over HTTP and names the payload field and ID of the record it touched. */
  const makeChange = (
    change: ArticleChange,
    cookie: string,
    sectionId: UUIDType,
    articleId: UUIDType,
  ) =>
    match(change)
      .with(ARTICLE_CHANGES.CREATE_SECTION, async () => {
        const response = await server()
          .post("/api/articles/section")
          .set("Cookie", cookie)
          .send({ language: "en" })
          .expect(201);
        return { subjectKey: "articleSectionId", subjectId: response.body.data.id };
      })
      .with(ARTICLE_CHANGES.RENAME_SECTION, async () => {
        await server()
          .patch(`/api/articles/section/${sectionId}`)
          .set("Cookie", cookie)
          .send({ translations: [{ language: "en", title: "Renamed" }] })
          .expect(200);
        return { subjectKey: "articleSectionId", subjectId: sectionId };
      })
      .with(ARTICLE_CHANGES.ADD_SECTION_LANGUAGE, async () => {
        await server()
          .post(`/api/articles/section/${sectionId}/language`)
          .set("Cookie", cookie)
          .send({ language: "de" })
          .expect(201);
        return { subjectKey: "articleSectionId", subjectId: sectionId };
      })
      .with(ARTICLE_CHANGES.REMOVE_SECTION_LANGUAGE, async () => {
        await server()
          .delete(`/api/articles/section/${sectionId}/language?language=pl`)
          .set("Cookie", cookie)
          .expect(200);
        return { subjectKey: "articleSectionId", subjectId: sectionId };
      })
      .with(ARTICLE_CHANGES.DELETE_SECTION, async () => {
        await server()
          .delete(`/api/articles/section/${sectionId}`)
          .set("Cookie", cookie)
          .expect(200);
        return { subjectKey: "articleSectionId", subjectId: sectionId };
      })
      .with(ARTICLE_CHANGES.CREATE_ARTICLE, async () => {
        const response = await server()
          .post("/api/articles/article")
          .set("Cookie", cookie)
          .send({ language: "en", sectionId })
          .expect(201);
        return { subjectKey: "articleId", subjectId: response.body.data.id };
      })
      .with(ARTICLE_CHANGES.UPDATE_ARTICLE, async () => {
        await server()
          .patch(`/api/articles/${articleId}`)
          .set("Cookie", cookie)
          .field("translations", JSON.stringify([{ language: "en", title: "Updated title" }]))
          .expect(200);
        return { subjectKey: "articleId", subjectId: articleId };
      })
      .with(ARTICLE_CHANGES.ADD_ARTICLE_LANGUAGE, async () => {
        await server()
          .post(`/api/articles/article/${articleId}`)
          .set("Cookie", cookie)
          .send({ language: "de" })
          .expect(201);
        return { subjectKey: "articleId", subjectId: articleId };
      })
      .with(ARTICLE_CHANGES.REMOVE_ARTICLE_LANGUAGE, async () => {
        await server()
          .delete(`/api/articles/${articleId}/language?language=pl`)
          .set("Cookie", cookie)
          .expect(200);
        return { subjectKey: "articleId", subjectId: articleId };
      })
      .with(ARTICLE_CHANGES.DELETE_ARTICLE, async () => {
        await server().delete(`/api/articles/${articleId}`).set("Cookie", cookie).expect(200);
        return { subjectKey: "articleId", subjectId: articleId };
      })
      .exhaustive();

  describe("recorded events", () => {
    it.each(ARTICLE_CHANGE_EVENT_CASES)(
      "records $eventType for $change",
      async ({ change, eventType, payloadKey }) => {
        const { admin, cookie, emptySection, article } = await arrangeAdminWithContent();

        const { subjectKey, subjectId } = await makeChange(
          change,
          cookie,
          emptySection.id,
          article.id,
        );

        expect(await helpers.findArticleOutboxEvents()).toEqual([
          {
            eventType,
            payload: {
              [payloadKey]: expect.objectContaining({
                [subjectKey]: subjectId,
                actor: expect.objectContaining({ userId: admin.id }),
              }),
            },
          },
        ]);
      },
    );

    it("records the section title before and after a rename", async () => {
      const { cookie, emptySection, article } = await arrangeAdminWithContent();

      await makeChange(ARTICLE_CHANGES.RENAME_SECTION, cookie, emptySection.id, article.id);

      const [{ payload }] = await helpers.findArticleOutboxEvents();
      expect(payload).toEqual({
        articleSectionUpdateData: expect.objectContaining({
          action: "update",
          language: "en",
          previousArticleSectionData: expect.objectContaining({ title: "Guides" }),
          updatedArticleSectionData: expect.objectContaining({
            title: "Renamed",
            translations: { en: { title: "Renamed" }, pl: { title: "Poradniki" } },
          }),
        }),
      });
    });

    it("records the article before and after an update", async () => {
      const { cookie, emptySection, article } = await arrangeAdminWithContent();

      await makeChange(ARTICLE_CHANGES.UPDATE_ARTICLE, cookie, emptySection.id, article.id);

      const [{ payload }] = await helpers.findArticleOutboxEvents();
      expect(payload).toEqual({
        articleUpdateData: expect.objectContaining({
          action: "update",
          language: "en",
          previousArticleData: expect.objectContaining({ title: "Original title" }),
          updatedArticleData: expect.objectContaining({
            title: "Updated title",
            availableLocales: ["en", "pl"],
          }),
        }),
      });
    });

    it("records the title and languages of a deleted article", async () => {
      const { cookie, emptySection, article } = await arrangeAdminWithContent();

      await makeChange(ARTICLE_CHANGES.DELETE_ARTICLE, cookie, emptySection.id, article.id);

      const [{ payload }] = await helpers.findArticleOutboxEvents();
      expect(payload).toEqual({
        articleDeleteData: expect.objectContaining({
          title: "Original title",
          baseLanguage: "en",
          availableLocales: ["en", "pl"],
        }),
      });
    });

    it("records one deletion when the same article is deleted twice", async () => {
      const { cookie, emptySection, article } = await arrangeAdminWithContent();

      await makeChange(ARTICLE_CHANGES.DELETE_ARTICLE, cookie, emptySection.id, article.id);
      await makeChange(ARTICLE_CHANGES.DELETE_ARTICLE, cookie, emptySection.id, article.id);

      const events = await helpers.findArticleOutboxEvents();
      expect(events.map(({ eventType }) => eventType)).toEqual(["DeleteArticleEvent"]);
    });

    it.each(UNRECORDED_CHANGE_CASES)("records nothing for $change", async ({ change, status }) => {
      const { cookie, emptySection, article } = await arrangeAdminWithContent();
      const otherCreatorCookie = await cookieFor(await helpers.arrangeContentCreator(), app);

      const response = await match<UnrecordedChange>(change)
        .with(UNRECORDED_CHANGES.SAME_SECTION_TITLE, () =>
          server()
            .patch(`/api/articles/section/${emptySection.id}`)
            .set("Cookie", cookie)
            .send({ translations: [{ language: "en", title: "Guides" }] }),
        )
        .with(UNRECORDED_CHANGES.REJECTED_ARTICLE_UPDATE, () =>
          server()
            .patch(`/api/articles/${article.id}`)
            .set("Cookie", cookie)
            .field("translations", JSON.stringify([{ language: "en", title: " " }])),
        )
        .with(UNRECORDED_CHANGES.FOREIGN_ARTICLE_DELETE, () =>
          server().delete(`/api/articles/${article.id}`).set("Cookie", otherCreatorCookie),
        )
        .exhaustive();

      expect(response.status).toBe(status);
      expect(await helpers.findArticleOutboxEvents()).toEqual([]);
    });
  });

  describe("activity log", () => {
    const findActivityLogs = (resourceIds: UUIDType[]) =>
      runInTenant(() =>
        tenantDb
          .select({
            actionType: activityLogs.actionType,
            resourceType: activityLogs.resourceType,
            resourceId: activityLogs.resourceId,
            actorId: activityLogs.actorId,
          })
          .from(activityLogs)
          .where(inArray(activityLogs.resourceId, resourceIds))
          .orderBy(asc(activityLogs.createdAt)),
      );

    it("logs the lifecycle of a section and its article once the events are delivered", async () => {
      const admin = await helpers.arrangeAdmin();
      const cookie = await cookieFor(admin, app);

      const createdSection = await server()
        .post("/api/articles/section")
        .set("Cookie", cookie)
        .send({ language: "en" })
        .expect(201);
      const sectionId = createdSection.body.data.id;
      const createdArticle = await server()
        .post("/api/articles/article")
        .set("Cookie", cookie)
        .send({ language: "en", sectionId })
        .expect(201);
      const articleId = createdArticle.body.data.id;
      await makeChange(ARTICLE_CHANGES.UPDATE_ARTICLE, cookie, sectionId, articleId);
      await makeChange(ARTICLE_CHANGES.DELETE_ARTICLE, cookie, sectionId, articleId);

      const logs = await waitForOutbox(
        app,
        () => findActivityLogs([sectionId, articleId]),
        (found) => found.length === 4,
      );

      expect(logs).toEqual([
        {
          actionType: ACTIVITY_LOG_ACTION_TYPES.CREATE,
          resourceType: ACTIVITY_LOG_RESOURCE_TYPES.ARTICLE_SECTION,
          resourceId: sectionId,
          actorId: admin.id,
        },
        {
          actionType: ACTIVITY_LOG_ACTION_TYPES.CREATE,
          resourceType: ACTIVITY_LOG_RESOURCE_TYPES.ARTICLE,
          resourceId: articleId,
          actorId: admin.id,
        },
        {
          actionType: ACTIVITY_LOG_ACTION_TYPES.UPDATE,
          resourceType: ACTIVITY_LOG_RESOURCE_TYPES.ARTICLE,
          resourceId: articleId,
          actorId: admin.id,
        },
        {
          actionType: ACTIVITY_LOG_ACTION_TYPES.DELETE,
          resourceType: ACTIVITY_LOG_RESOURCE_TYPES.ARTICLE,
          resourceId: articleId,
          actorId: admin.id,
        },
      ]);
    });
  });
});
