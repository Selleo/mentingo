import request from "supertest";
import { match } from "ts-pattern";

import { createArticlesE2EContext, type ArticleHelpers } from "../../../test/helpers/articles";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  SECTION_LANGUAGE_CHANGES,
  SECTION_LANGUAGE_REJECTION_CASES,
  SECTION_PLACEHOLDER_CASES,
  SECTION_UPDATE_REJECTION_CASES,
  type SectionLanguageChange,
} from "./articles-sections.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

const UNKNOWN_SECTION_ID = "00000000-0000-4000-8000-000000000000";

describe("Article sections (e2e)", () => {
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

  const arrangeAdminCookie = async () => cookieFor(await helpers.arrangeAdmin(), app);

  const getSection = (sectionId: UUIDType, cookie: string, language = "en") =>
    request(app.getHttpServer())
      .get(`/api/articles/section/${sectionId}?language=${language}`)
      .set("Cookie", cookie);

  const deleteSection = (sectionId: UUIDType, cookie: string) =>
    request(app.getHttpServer()).delete(`/api/articles/section/${sectionId}`).set("Cookie", cookie);

  describe("creating sections", () => {
    it.each(SECTION_PLACEHOLDER_CASES)(
      "names a new $language section $placeholder",
      async ({ language, placeholder }) => {
        const cookie = await arrangeAdminCookie();

        const response = await request(app.getHttpServer())
          .post("/api/articles/section")
          .set("Cookie", cookie)
          .send({ language })
          .expect(201);
        const details = await getSection(response.body.data.id, cookie, language).expect(200);

        expect(details.body.data).toEqual({
          id: response.body.data.id,
          title: placeholder,
          baseLanguage: language,
          availableLocales: [language],
          assignedArticlesCount: 0,
        });
      },
    );

    it("lets a content creator create and rename a section", async () => {
      const cookie = await cookieFor(await helpers.arrangeContentCreator(), app);

      const created = await request(app.getHttpServer())
        .post("/api/articles/section")
        .set("Cookie", cookie)
        .send({ language: "en" })
        .expect(201);
      await request(app.getHttpServer())
        .patch(`/api/articles/section/${created.body.data.id}`)
        .set("Cookie", cookie)
        .send({ translations: [{ language: "en", title: "Onboarding" }] })
        .expect(200);

      const details = await getSection(created.body.data.id, cookie).expect(200);
      expect(details.body.data.title).toBe("Onboarding");
    });
  });

  describe("section details", () => {
    it("counts the published articles assigned to the section", async () => {
      const admin = await helpers.arrangeAdmin();
      const section = await helpers.arrangeSection();
      const otherSection = await helpers.arrangeSection();
      await helpers.arrangeArticle({ authorId: admin.id, articleSectionId: section.id });
      await helpers.arrangeArticle({ authorId: admin.id, articleSectionId: section.id });
      await helpers.arrangeArticle({ authorId: admin.id, articleSectionId: otherSection.id });

      const response = await getSection(section.id, await cookieFor(admin, app)).expect(200);

      expect(response.body.data.assignedArticlesCount).toBe(2);
    });

    it("rejects a student", async () => {
      const section = await helpers.arrangeSection();
      const student = await helpers.arrangeStudent();

      await getSection(section.id, await cookieFor(student, app)).expect(403);
    });

    it.each([
      { action: "reading", method: "get", path: `section/${UNKNOWN_SECTION_ID}?language=en` },
      { action: "renaming", method: "patch", path: `section/${UNKNOWN_SECTION_ID}` },
      { action: "translating", method: "post", path: `section/${UNKNOWN_SECTION_ID}/language` },
      { action: "deleting", method: "delete", path: `section/${UNKNOWN_SECTION_ID}` },
    ] as const)(
      "answers not found when $action a section that does not exist",
      async ({ method, path }) => {
        const response = await request(app.getHttpServer())
          [method](`/api/articles/${path}`)
          .set("Cookie", await arrangeAdminCookie())
          .send({ language: "pl", translations: [{ language: "en", title: "Renamed" }] });

        expect(response.status).toBe(404);
        expect(response.body.message).toBe("adminArticleView.toast.notFoundError");
      },
    );
  });

  describe("section languages", () => {
    const requestLanguageChange = (
      change: SectionLanguageChange,
      sectionId: UUIDType,
      cookie: string,
    ) =>
      match(change)
        .with(SECTION_LANGUAGE_CHANGES.ADD_EXISTING, () =>
          request(app.getHttpServer())
            .post(`/api/articles/section/${sectionId}/language`)
            .set("Cookie", cookie)
            .send({ language: "pl" }),
        )
        .with(SECTION_LANGUAGE_CHANGES.REMOVE_BASE, SECTION_LANGUAGE_CHANGES.REMOVE_ONLY, () =>
          request(app.getHttpServer())
            .delete(`/api/articles/section/${sectionId}/language?language=en`)
            .set("Cookie", cookie),
        )
        .with(SECTION_LANGUAGE_CHANGES.REMOVE_MISSING, () =>
          request(app.getHttpServer())
            .delete(`/api/articles/section/${sectionId}/language?language=pl`)
            .set("Cookie", cookie),
        )
        .exhaustive();

    it.each(SECTION_LANGUAGE_REJECTION_CASES)(
      "rejects $change",
      async ({ change, locales, error }) => {
        const titles = Object.fromEntries(
          locales.map((language) => [language, `${language} title`]),
        );
        const section = await helpers.arrangeTranslatedSection(titles);

        const response = await requestLanguageChange(
          change,
          section.id,
          await arrangeAdminCookie(),
        );

        expect(response.status).toBe(400);
        expect(response.body.message).toBe(error);
        expect(await helpers.findSection(section.id)).toMatchObject({
          availableLocales: locales,
          title: titles,
        });
      },
    );

    it("gives an added language a placeholder title", async () => {
      const cookie = await arrangeAdminCookie();
      const section = await helpers.arrangeSection({ title: "Guides" });

      const response = await request(app.getHttpServer())
        .post(`/api/articles/section/${section.id}/language`)
        .set("Cookie", cookie)
        .send({ language: "pl" })
        .expect(201);

      expect(response.body.data).toEqual({ id: section.id, title: "Sekcja bez tytułu" });
      expect(await helpers.findSection(section.id)).toMatchObject({
        availableLocales: ["en", "pl"],
        title: { en: "Guides", pl: "Sekcja bez tytułu" },
      });
    });

    it("drops the title of a removed language", async () => {
      const section = await helpers.arrangeTranslatedSection({ en: "Guides", pl: "Poradniki" });

      await request(app.getHttpServer())
        .delete(`/api/articles/section/${section.id}/language?language=pl`)
        .set("Cookie", await arrangeAdminCookie())
        .expect(200);

      expect(await helpers.findSection(section.id)).toMatchObject({
        availableLocales: ["en"],
        title: { en: "Guides" },
      });
    });
  });

  describe("renaming sections", () => {
    it.each(SECTION_UPDATE_REJECTION_CASES)(
      "rejects an update that $update",
      async ({ translations }) => {
        const section = await helpers.arrangeSection({ title: "Guides" });

        const response = await request(app.getHttpServer())
          .patch(`/api/articles/section/${section.id}`)
          .set("Cookie", await arrangeAdminCookie())
          .send({ translations });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("adminArticleView.toast.updateError");
        expect(await helpers.findSection(section.id)).toMatchObject({ title: { en: "Guides" } });
      },
    );
  });

  describe("deleting sections", () => {
    it("deletes a section without articles", async () => {
      const section = await helpers.arrangeSection();

      await deleteSection(section.id, await arrangeAdminCookie()).expect(200);

      expect(await helpers.findSection(section.id)).toBeUndefined();
    });

    it("refuses to delete a section that holds a published article", async () => {
      const admin = await helpers.arrangeAdmin();
      const section = await helpers.arrangeSection();
      const article = await helpers.arrangeArticle({
        authorId: admin.id,
        articleSectionId: section.id,
      });

      const response = await deleteSection(section.id, await cookieFor(admin, app)).expect(400);

      expect(response.body.message).toBe("adminArticleView.toast.sectionHasAssignedArticles");
      expect(await helpers.findSection(section.id)).toBeDefined();
      expect(await helpers.findArticle(article.id)).toBeDefined();
    });

    it("deletes a section whose articles were all deleted", async () => {
      const admin = await helpers.arrangeAdmin();
      const section = await helpers.arrangeSection();
      await helpers.arrangeArticle({
        authorId: admin.id,
        articleSectionId: section.id,
        archived: true,
        isPublic: false,
      });

      await deleteSection(section.id, await cookieFor(admin, app)).expect(200);

      expect(await helpers.findSection(section.id)).toBeUndefined();
    });

    it("rejects a student", async () => {
      const section = await helpers.arrangeSection();
      const student = await helpers.arrangeStudent();

      await deleteSection(section.id, await cookieFor(student, app)).expect(403);

      expect(await helpers.findSection(section.id)).toBeDefined();
    });
  });
});
