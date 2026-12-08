import { faker } from "@faker-js/faker";
import { ENTITY_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import {
  CreateArticleEvent,
  CreateArticleLanguageEvent,
  CreateArticleSectionEvent,
  CreateSectionLanguageEvent,
  DeleteArticleEvent,
  DeleteArticleLanguageEvent,
  DeleteArticleSectionEvent,
  DeleteSectionLanguageEvent,
  UpdateArticleEvent,
  UpdateArticleSectionEvent,
} from "src/events";
import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { DB } from "src/storage/db/db.providers";
import {
  articleSections,
  articles,
  outboxEvents,
  resourceEntity,
  resources,
  searchDocuments,
  settings,
} from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import { createE2ETest } from "../create-e2e-test";
import {
  createArticleFactory,
  createArticleSectionFactory,
  type ArticleSectionTest,
  type ArticleTest,
  type ArticleTranslation,
} from "../factory/article.factory";
import { createResourceFactory, type ResourceTest } from "../factory/resource.factory";
import { createUserFactory } from "../factory/user.factory";

import { DEFAULT_E2E_GLOBAL_SETTINGS } from "./e2e-settings";

import type { Provider } from "@nestjs/common";
import type { SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { DEFAULT_GLOBAL_SETTINGS } from "src/settings/constants/settings.constants";

type RunInTenant = <T>(work: () => Promise<T>) => Promise<T>;

export const ARTICLE_USER_PASSWORD = "Password123!";

export const ARTICLE_EVENT_TYPES = [
  CreateArticleEvent.name,
  UpdateArticleEvent.name,
  DeleteArticleEvent.name,
  CreateArticleLanguageEvent.name,
  DeleteArticleLanguageEvent.name,
  CreateArticleSectionEvent.name,
  UpdateArticleSectionEvent.name,
  DeleteArticleSectionEvent.name,
  CreateSectionLanguageEvent.name,
  DeleteSectionLanguageEvent.name,
];

type ArticleSettings = Partial<typeof DEFAULT_GLOBAL_SETTINGS>;

type ArticleOverrides = Partial<ArticleTest> & { authorId: UUIDType };

/**
 * Seeds and reads article state through the tenant-scoped (RLS) connection.
 * Every database call runs inside `runInTenant`; HTTP sign-in stays outside the tenant scope.
 */
export const createArticleHelpers = ({
  db,
  runInTenant,
}: {
  db: DatabasePg;
  runInTenant: RunInTenant;
}) => {
  const credentialedUserFactory = () =>
    createUserFactory(db).withCredentials({ password: ARTICLE_USER_PASSWORD });

  const arrangeAdmin = () =>
    runInTenant(() =>
      credentialedUserFactory().withAdminSettings(db).create({ role: SYSTEM_ROLE_SLUGS.ADMIN }),
    );

  const arrangeContentCreator = () =>
    runInTenant(() =>
      credentialedUserFactory()
        .withContentCreatorSettings(db)
        .create({ role: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR }),
    );

  const arrangeStudent = () =>
    runInTenant(() =>
      credentialedUserFactory().withUserSettings(db).create({ role: SYSTEM_ROLE_SLUGS.STUDENT }),
    );

  const arrangeTrainer = () =>
    runInTenant(() =>
      credentialedUserFactory().withTrainerSettings(db).create({ role: SYSTEM_ROLE_SLUGS.TRAINER }),
    );

  /** Creates a user without credentials; pass the tenant when seeding outside the default one. */
  const arrangeAuthor = (tenantId?: UUIDType) =>
    runInTenant(() => createUserFactory(db).create({ tenantId }));

  /** Turns articles on and opens them to anonymous visitors unless the overrides say otherwise. */
  const arrangeArticleSettings = (overrides: ArticleSettings = {}) =>
    runInTenant(() =>
      db
        .update(settings)
        .set({
          settings: settingsToJSONBuildObject({
            ...DEFAULT_E2E_GLOBAL_SETTINGS,
            articlesEnabled: true,
            unregisteredUserArticlesAccessibility: true,
            ...overrides,
          }),
        })
        .where(isNull(settings.userId)),
    );

  const arrangeSection = (overrides: Partial<ArticleSectionTest> = {}) =>
    runInTenant(() => createArticleSectionFactory(db).create(overrides));

  const arrangeTranslatedSection = (titles: Partial<Record<SupportedLanguages, string>>) =>
    runInTenant(() => createArticleSectionFactory(db).withTranslations(titles).create());

  const arrangeArticle = (overrides: ArticleOverrides) =>
    runInTenant(() => createArticleFactory(db).create(overrides));

  const arrangeTranslatedArticle = (
    overrides: ArticleOverrides,
    translations: Partial<Record<SupportedLanguages, ArticleTranslation>>,
  ) => runInTenant(() => createArticleFactory(db).withTranslations(translations).create(overrides));

  const arrangeAttachment = (articleId: UUIDType | null, overrides: Partial<ResourceTest> = {}) =>
    runInTenant(() => {
      const resourceFactory = createResourceFactory(db);
      const attachment = {
        reference: `articles/${faker.string.uuid()}.pdf`,
        contentType: "application/pdf",
        ...overrides,
      };

      if (!articleId) return resourceFactory.create(attachment);

      return resourceFactory
        .linkedTo({ entityId: articleId, entityType: ENTITY_TYPES.ARTICLES })
        .create(attachment);
    });

  const arrangeCover = (articleId: UUIDType, language: SupportedLanguages) =>
    runInTenant(() =>
      createResourceFactory(db)
        .linkedTo({
          entityId: articleId,
          entityType: ENTITY_TYPES.ARTICLES,
          relationshipType: RESOURCE_RELATIONSHIP_TYPES.COVER,
        })
        .create({
          title: { [language]: "cover.png" },
          description: { [SUPPORTED_LANGUAGES.EN]: "" },
          reference: `articles/covers/${faker.string.uuid()}.png`,
          contentType: "image/png",
        }),
    );

  const findArticle = (articleId: UUIDType) =>
    runInTenant(async () => {
      const [found] = await db.select().from(articles).where(eq(articles.id, articleId));
      return found;
    });

  const findSection = (sectionId: UUIDType) =>
    runInTenant(async () => {
      const [found] = await db
        .select()
        .from(articleSections)
        .where(eq(articleSections.id, sectionId));
      return found;
    });

  const findActiveCoverIds = (articleId: UUIDType) =>
    runInTenant(async () => {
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
    });

  const findResource = (resourceId: UUIDType) =>
    runInTenant(async () => {
      const [found] = await db.select().from(resources).where(eq(resources.id, resourceId));
      return found;
    });

  const findArticleOutboxEvents = () =>
    runInTenant(() =>
      db
        .select({ eventType: outboxEvents.eventType, payload: outboxEvents.payload })
        .from(outboxEvents)
        .where(inArray(outboxEvents.eventType, ARTICLE_EVENT_TYPES))
        .orderBy(asc(outboxEvents.createdAt)),
    );

  const findSearchDocuments = (articleId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          documentType: searchDocuments.documentType,
          language: searchDocuments.language,
          content: searchDocuments.content,
        })
        .from(searchDocuments)
        .where(eq(searchDocuments.entityId, articleId))
        .orderBy(asc(searchDocuments.documentType), asc(searchDocuments.language)),
    );

  return {
    arrangeAdmin,
    arrangeContentCreator,
    arrangeStudent,
    arrangeTrainer,
    arrangeAuthor,
    arrangeArticleSettings,
    arrangeSection,
    arrangeTranslatedSection,
    arrangeArticle,
    arrangeTranslatedArticle,
    arrangeAttachment,
    arrangeCover,
    findArticle,
    findSection,
    findActiveCoverIds,
    findResource,
    findArticleOutboxEvents,
    findSearchDocuments,
  };
};

export type ArticleHelpers = ReturnType<typeof createArticleHelpers>;

/** Boots the API with RLS enforced through the restricted app role and binds article helpers to the default tenant. */
export async function createArticlesE2EContext(
  options: { customProviders?: Provider[]; enableActivityLogs?: boolean } = {},
) {
  const e2e = await createE2ETest({ useDbProxy: true, ...options });
  const runInTenant: RunInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);

  return {
    app: e2e.app,
    db: e2e.db,
    dbAdmin: e2e.dbAdmin,
    tenantDb: e2e.app.get<DatabasePg>(DB),
    defaultTenantId: e2e.defaultTenantId,
    runAsTenant: e2e.runAsTenant,
    runInTenant,
    helpers: createArticleHelpers({ db: e2e.app.get<DatabasePg>(DB), runInTenant }),
  };
}

export type ArticlesE2EContext = Awaited<ReturnType<typeof createArticlesE2EContext>>;
