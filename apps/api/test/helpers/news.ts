import { faker } from "@faker-js/faker";
import { ENTITY_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { CreateNewsEvent, DeleteNewsEvent, UpdateNewsEvent } from "src/events";
import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { DEFAULT_GLOBAL_SETTINGS } from "src/settings/constants/settings.constants";
import {
  news,
  outboxEvents,
  resourceEntity,
  resources,
  searchDocuments,
  settings,
} from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import { createNewsFactory, type NewsTest } from "../factory/news.factory";
import { createResourceFactory, type ResourceTest } from "../factory/resource.factory";
import { createSettingsFactory } from "../factory/settings.factory";
import { createUserFactory } from "../factory/user.factory";

import type { truncateTables } from "./test-helpers";
import type { SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

type RunInTenant = <T>(fn: () => Promise<T>) => Promise<T>;

export const NEWS_TABLES: Parameters<typeof truncateTables>[1] = [
  "news",
  "resource_entity",
  "resources",
  "search_documents",
  "outbox_events",
  "settings",
  "credentials",
  "user_onboarding",
  "users",
];

const NEWS_EVENT_TYPES = [CreateNewsEvent.name, UpdateNewsEvent.name, DeleteNewsEvent.name];

export const NEWS_USER_PASSWORD = "Password123!";

export const PNG_FILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

export const PDF_FILE = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

/**
 * Seeds and reads news state through the tenant-scoped (RLS) connection.
 * Every database call runs inside `runInTenant`; HTTP sign-in stays outside the tenant scope.
 */
export const createNewsHelpers = ({
  db,
  runInTenant,
}: {
  db: DatabasePg;
  runInTenant: RunInTenant;
}) => {
  const credentialedUserFactory = () =>
    createUserFactory(db).withCredentials({ password: NEWS_USER_PASSWORD });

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

  const arrangeNewsSettings = (overrides: Partial<typeof DEFAULT_GLOBAL_SETTINGS> = {}) =>
    runInTenant(async () => {
      await createSettingsFactory(db).create();
      await db
        .update(settings)
        .set({
          settings: settingsToJSONBuildObject({
            ...DEFAULT_GLOBAL_SETTINGS,
            newsEnabled: true,
            unregisteredUserNewsAccessibility: true,
            ...overrides,
          }),
        })
        .where(isNull(settings.userId));
    });

  const arrangeNews = (overrides: Partial<NewsTest> & { authorId: UUIDType }) =>
    runInTenant(() => createNewsFactory(db).create(overrides));

  const arrangeAttachment = (newsId: UUIDType | null, overrides: Partial<ResourceTest> = {}) =>
    runInTenant(() => {
      const resourceFactory = createResourceFactory(db);
      const attachment = {
        reference: `news/${faker.string.uuid()}.pdf`,
        contentType: "application/pdf",
        ...overrides,
      };

      if (!newsId) return resourceFactory.create(attachment);

      return resourceFactory
        .linkedTo({ entityId: newsId, entityType: ENTITY_TYPES.NEWS })
        .create(attachment);
    });

  const arrangeCover = (newsId: UUIDType, language: SupportedLanguages) =>
    runInTenant(() =>
      createResourceFactory(db)
        .linkedTo({
          entityId: newsId,
          entityType: ENTITY_TYPES.NEWS,
          relationshipType: RESOURCE_RELATIONSHIP_TYPES.COVER,
        })
        .create({
          title: { [language]: "cover.png" },
          description: { [SUPPORTED_LANGUAGES.EN]: "" },
          reference: `news/covers/${faker.string.uuid()}.png`,
          contentType: "image/png",
        }),
    );

  const findNews = (newsId: UUIDType) =>
    runInTenant(async () => {
      const [found] = await db.select().from(news).where(eq(news.id, newsId));
      return found;
    });

  const findActiveCoverIds = (newsId: UUIDType) =>
    runInTenant(async () => {
      const covers = await db
        .select({ id: resources.id })
        .from(resources)
        .innerJoin(resourceEntity, eq(resourceEntity.resourceId, resources.id))
        .where(
          and(
            eq(resourceEntity.entityId, newsId),
            eq(resourceEntity.relationshipType, RESOURCE_RELATIONSHIP_TYPES.COVER),
            eq(resources.archived, false),
          ),
        );

      return covers.map(({ id }) => id);
    });

  const findNewsOutboxEvents = () =>
    runInTenant(() =>
      db
        .select({ eventType: outboxEvents.eventType, payload: outboxEvents.payload })
        .from(outboxEvents)
        .where(inArray(outboxEvents.eventType, NEWS_EVENT_TYPES))
        .orderBy(asc(outboxEvents.createdAt)),
    );

  const findSearchDocuments = (newsId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          documentType: searchDocuments.documentType,
          language: searchDocuments.language,
          content: searchDocuments.content,
        })
        .from(searchDocuments)
        .where(eq(searchDocuments.entityId, newsId)),
    );

  return {
    arrangeAdmin,
    arrangeContentCreator,
    arrangeStudent,
    arrangeNewsSettings,
    arrangeNews,
    arrangeAttachment,
    arrangeCover,
    findNews,
    findActiveCoverIds,
    findNewsOutboxEvents,
    findSearchDocuments,
  };
};
