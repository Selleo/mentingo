import { eq } from "drizzle-orm";
import request from "supertest";

import { articleSections, articles } from "src/storage/schema";

import { createTenantFactory } from "../../../test/factory/tenant.factory";
import {
  createArticleHelpers,
  createArticlesE2EContext,
  type ArticleHelpers,
} from "../../../test/helpers/articles";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

describe("Article tenant isolation (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ArticleHelpers;
  let otherTenantHelpers: ArticleHelpers;
  let otherTenantId: UUIDType;

  beforeAll(async () => {
    const context = await createArticlesE2EContext();
    ({ app, db, dbAdmin, helpers } = context);
    ({ id: otherTenantId } = await createTenantFactory(dbAdmin).create());
    otherTenantHelpers = createArticleHelpers({
      db: context.tenantDb,
      runInTenant: (work) => context.runAsTenant(otherTenantId, work),
    });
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

  /** Seeds a public published article with an attachment in the other tenant and checks it landed there. */
  const arrangeOtherTenantArticle = async () => {
    const author = await otherTenantHelpers.arrangeAuthor(otherTenantId);
    const section = await otherTenantHelpers.arrangeSection({ title: "Foreign section" });
    const article = await otherTenantHelpers.arrangeArticle({
      authorId: author.id,
      articleSectionId: section.id,
      title: "Foreign article",
    });
    const attachment = await otherTenantHelpers.arrangeAttachment(article.id);

    const [storedArticle] = await dbAdmin
      .select({ tenantId: articles.tenantId })
      .from(articles)
      .where(eq(articles.id, article.id));
    expect(storedArticle).toEqual({ tenantId: otherTenantId });

    return { section, article, attachment };
  };

  const findOtherTenantArticle = async (articleId: UUIDType) => {
    const [found] = await dbAdmin
      .select({ title: articles.title, archived: articles.archived })
      .from(articles)
      .where(eq(articles.id, articleId));

    return found;
  };

  it("keeps another tenant's article out of the list, details and table of contents", async () => {
    const { article } = await arrangeOtherTenantArticle();
    const ownArticle = await helpers.arrangeArticle({
      authorId: (await helpers.arrangeAdmin()).id,
    });
    const studentCookie = await cookieFor(await helpers.arrangeStudent(), app);

    const list = await request(app.getHttpServer())
      .get("/api/articles?language=en")
      .set("Cookie", studentCookie)
      .expect(200);
    const toc = await request(app.getHttpServer())
      .get("/api/articles/toc?language=en")
      .set("Cookie", studentCookie)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/articles/${article.id}?language=en`)
      .set("Cookie", studentCookie)
      .expect(404);

    expect(list.body.map(({ id }: { id: UUIDType }) => id)).toEqual([ownArticle.id]);
    expect(toc.body.data.sections).toEqual([
      expect.objectContaining({ articles: [expect.objectContaining({ id: ownArticle.id })] }),
    ]);
  });

  it("does not let an admin edit or delete another tenant's article", async () => {
    const { article } = await arrangeOtherTenantArticle();
    const adminCookie = await cookieFor(await helpers.arrangeAdmin(), app);

    await request(app.getHttpServer())
      .patch(`/api/articles/${article.id}`)
      .set("Cookie", adminCookie)
      .field("translations", JSON.stringify([{ language: "en", title: "Hijacked" }]))
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/articles/${article.id}`)
      .set("Cookie", adminCookie)
      .expect(404);

    expect(await findOtherTenantArticle(article.id)).toEqual({
      title: { en: "Foreign article" },
      archived: false,
    });
  });

  it("does not let an admin read or delete another tenant's section", async () => {
    const { section } = await arrangeOtherTenantArticle();
    const adminCookie = await cookieFor(await helpers.arrangeAdmin(), app);

    await request(app.getHttpServer())
      .get(`/api/articles/section/${section.id}?language=en`)
      .set("Cookie", adminCookie)
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/articles/section/${section.id}`)
      .set("Cookie", adminCookie)
      .expect(404);

    const [storedSection] = await dbAdmin
      .select({ id: articleSections.id })
      .from(articleSections)
      .where(eq(articleSections.id, section.id));
    expect(storedSection).toEqual({ id: section.id });
  });

  it("does not stream another tenant's article resource", async () => {
    const { attachment } = await arrangeOtherTenantArticle();

    await request(app.getHttpServer())
      .get(`/api/articles/articles-resource/${attachment.id}`)
      .set("Cookie", await cookieFor(await helpers.arrangeAdmin(), app))
      .expect(404);
  });
});
