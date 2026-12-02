import { Inject, Injectable } from "@nestjs/common";
import { ENTITY_TYPES, NEWS_STATUS, type SupportedLanguages } from "@repo/shared";
import {
  and,
  arrayContains,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { match } from "ts-pattern";

import { DatabasePg } from "src/common";
import { buildJsonbField, deleteJsonbField } from "src/common/helpers/sqlHelpers";
import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import { news, resourceEntity, resources, users } from "src/storage/schema";

import { NEWS_ADJACENT_DIRECTIONS, NEWS_SORT_COLUMNS } from "./constants";

import type {
  NewsAdjacentDirection,
  NewsCoverRecord,
  NewsListQuery,
  NewsRecord,
  NewsResourceRecord,
  NewsSortColumn,
  NewsUpdateValues,
  NewsVisibilityFilter,
} from "./news.types";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { UUIDType } from "src/common";

@Injectable()
export class NewsRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async createNews(values: {
    title: string;
    language: SupportedLanguages;
    authorId: UUIDType;
  }): Promise<{ id: UUIDType; title: string } | undefined> {
    const [createdNews] = await this.db
      .insert(news)
      .values({
        title: buildJsonbField(values.language, values.title),
        baseLanguage: values.language,
        availableLocales: [values.language],
        authorId: values.authorId,
      })
      .returning({
        id: news.id,
        title: this.localizationService.getFieldByLanguage(news.title, values.language),
      });

    return createdNews;
  }

  async findNews(newsId: UUIDType): Promise<NewsRecord | undefined> {
    const [record] = await this.db.select().from(news).where(eq(news.id, newsId));

    return record;
  }

  async findNewsForUpdate(newsId: UUIDType): Promise<NewsRecord | undefined> {
    const [record] = await this.db.select().from(news).where(eq(news.id, newsId)).for("update");

    return record;
  }

  async findNewsTitle(newsId: UUIDType, language: SupportedLanguages) {
    const [newsTitle] = await this.db
      .select({
        id: news.id,
        title: this.localizationService.getFieldByLanguage(news.title, language),
      })
      .from(news)
      .where(eq(news.id, newsId));

    return newsTitle;
  }

  async updateNews(newsId: UUIDType, values: NewsUpdateValues) {
    await this.db.update(news).set(values).where(eq(news.id, newsId));
  }

  async updateNewsLocales(
    newsId: UUIDType,
    availableLocales: SupportedLanguages[],
    language: SupportedLanguages,
  ) {
    const [updatedNews] = await this.db
      .update(news)
      .set({ availableLocales })
      .where(eq(news.id, newsId))
      .returning({
        id: news.id,
        title: this.localizationService.getFieldByLanguage(news.title, language),
      });

    return updatedNews;
  }

  async removeNewsLanguage(
    newsId: UUIDType,
    language: SupportedLanguages,
    remainingLocales: SupportedLanguages[],
  ) {
    const [updatedNews] = await this.db
      .update(news)
      .set({
        availableLocales: remainingLocales,
        title: deleteJsonbField(news.title, language),
        content: deleteJsonbField(news.content, language),
        summary: deleteJsonbField(news.summary, language),
      })
      .where(eq(news.id, newsId))
      .returning({ id: news.id, availableLocales: news.availableLocales });

    return updatedNews;
  }

  async archiveNews(newsId: UUIDType) {
    const [archivedNews] = await this.db
      .update(news)
      .set({ archived: true, isPublic: false })
      .where(eq(news.id, newsId))
      .returning({ id: news.id });

    return archivedNews;
  }

  async findNewsPage({
    language,
    useBaseLanguageFallback,
    filter,
    sortBy,
    pagination,
  }: NewsListQuery) {
    return this.db
      .select(this.selectLocalizedNews(language, useBaseLanguageFallback))
      .from(news)
      .leftJoin(users, eq(users.id, news.authorId))
      .where(and(...this.buildVisibilityConditions(filter)))
      .orderBy(desc(this.getSortColumn(sortBy)))
      .limit(pagination.perPage)
      .offset(pagination.offset);
  }

  async countNews(filter: NewsVisibilityFilter) {
    const [{ totalItems }] = await this.db
      .select({ totalItems: count() })
      .from(news)
      .where(and(...this.buildVisibilityConditions(filter)));

    return totalItems;
  }

  async findNewsDetails(
    newsId: UUIDType,
    language: SupportedLanguages,
    useBaseLanguageFallback: boolean,
    filter: NewsVisibilityFilter,
  ) {
    const [details] = await this.db
      .select(this.selectLocalizedNews(language, useBaseLanguageFallback))
      .from(news)
      .leftJoin(users, eq(users.id, news.authorId))
      .where(and(eq(news.id, newsId), ...this.buildVisibilityConditions(filter)));

    return details;
  }

  async findAdjacentNewsId(
    referenceDate: string,
    direction: NewsAdjacentDirection,
    filter: NewsVisibilityFilter,
  ): Promise<UUIDType | null> {
    const { dateCondition, ordering } = match(direction)
      .with(NEWS_ADJACENT_DIRECTIONS.NEXT, () => ({
        dateCondition: gt(news.publishedAt, referenceDate),
        ordering: asc(news.publishedAt),
      }))
      .with(NEWS_ADJACENT_DIRECTIONS.PREVIOUS, () => ({
        dateCondition: lt(news.publishedAt, referenceDate),
        ordering: desc(news.publishedAt),
      }))
      .exhaustive();

    const [adjacentNews] = await this.db
      .select({ id: news.id })
      .from(news)
      .where(and(...this.buildVisibilityConditions(filter), dateCondition))
      .orderBy(ordering)
      .limit(1);

    return adjacentNews?.id ?? null;
  }

  async findNewsCovers(newsIds: UUIDType[]): Promise<NewsCoverRecord[]> {
    if (!newsIds.length) return [];

    return this.db
      .select({
        id: resources.id,
        reference: resources.reference,
        contentType: resources.contentType,
        title: resources.title,
        description: resources.description,
        metadata: resources.metadata,
        newsId: resourceEntity.entityId,
      })
      .from(resources)
      .innerJoin(resourceEntity, eq(resourceEntity.resourceId, resources.id))
      .where(
        and(
          inArray(resourceEntity.entityId, newsIds),
          eq(resourceEntity.entityType, ENTITY_TYPES.NEWS),
          eq(resourceEntity.relationshipType, RESOURCE_RELATIONSHIP_TYPES.COVER),
          eq(resources.archived, false),
        ),
      );
  }

  async findNewsResource(resourceId: UUIDType): Promise<NewsResourceRecord | undefined> {
    const [resource] = await this.db
      .select({
        ...getTableColumns(resources),
        entityId: resourceEntity.entityId,
        entityType: resourceEntity.entityType,
      })
      .from(resources)
      .leftJoin(
        resourceEntity,
        and(
          eq(resourceEntity.resourceId, resources.id),
          eq(resourceEntity.entityType, ENTITY_TYPES.NEWS),
        ),
      )
      .where(and(eq(resources.id, resourceId), eq(resources.archived, false)));

    return resource;
  }

  private selectLocalizedNews(language: SupportedLanguages, useBaseLanguageFallback: boolean) {
    const localize = (column: AnyPgColumn) =>
      match(useBaseLanguageFallback)
        .with(true, () => this.localizationService.getLocalizedSqlField(column, language, news))
        .with(false, () => this.localizationService.getFieldByLanguage(column, language))
        .exhaustive();

    return {
      ...getTableColumns(news),
      title: localize(news.title),
      content: localize(news.content),
      summary: localize(news.summary),
      authorName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      authorDeleted: sql<boolean>`${users.deletedAt} IS NOT NULL`,
    };
  }

  private buildVisibilityConditions(filter: NewsVisibilityFilter) {
    const conditions: SQL[] = [eq(news.archived, false)];

    if (filter.status) conditions.push(this.buildStatusCondition(filter.status));
    if (filter.locale) conditions.push(arrayContains(news.availableLocales, [filter.locale]));
    if (filter.publicOnly) conditions.push(eq(news.isPublic, true));
    if (filter.authorId) conditions.push(eq(news.authorId, filter.authorId));
    if (filter.excludedId) conditions.push(ne(news.id, filter.excludedId));

    if (filter.publishedOrAuthoredBy) {
      const publishedOrAuthored = or(
        isNotNull(news.publishedAt),
        eq(news.authorId, filter.publishedOrAuthoredBy),
      );

      if (publishedOrAuthored) conditions.push(publishedOrAuthored);
    }

    return conditions;
  }

  private buildStatusCondition(status: NonNullable<NewsVisibilityFilter["status"]>) {
    return match(status)
      .with(NEWS_STATUS.PUBLISHED, () => isNotNull(news.publishedAt))
      .with(NEWS_STATUS.DRAFT, () => isNull(news.publishedAt))
      .exhaustive();
  }

  private getSortColumn(sortBy: NewsSortColumn): AnyColumn {
    return match(sortBy)
      .with(NEWS_SORT_COLUMNS.PUBLISHED_AT, () => news.publishedAt)
      .with(NEWS_SORT_COLUMNS.CREATED_AT, () => news.createdAt)
      .exhaustive();
  }
}
