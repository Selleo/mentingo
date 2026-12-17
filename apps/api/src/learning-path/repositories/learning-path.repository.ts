import { Inject, Injectable } from "@nestjs/common";
import { LEARNING_PATH_STATUSES, type SupportedLanguages } from "@repo/shared";
import { and, asc, count, eq, getTableColumns, isNotNull, or, sql, type SQL } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { buildJsonbField } from "src/common/helpers/sqlHelpers";
import { DEFAULT_PAGE_SIZE } from "src/common/pagination";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import { learningPaths, studentLearningPaths } from "src/storage/schema";

import {
  DEFAULT_LEARNING_PATH_SETTINGS,
  type LearningPathSettings,
} from "../types/learning-path-settings.types";

import type { LearningPathListQuery } from "../learning-path.repository.types";
import type { CreateLearningPathBody, LearningPathSchema } from "../learning-path.schema";
import type { LearningPathUpdateData } from "../learning-path.types";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class LearningPathRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  private buildCreateLearningPathValues(
    body: CreateLearningPathBody,
    currentUser: CurrentUserType,
  ) {
    const learningPathBody = body as CreateLearningPathBody & {
      certificateSignature?: string;
    };
    const settings: LearningPathSettings = {
      ...DEFAULT_LEARNING_PATH_SETTINGS,
      ...(body.settings?.certificateFontColor !== undefined
        ? { certificateFontColor: body.settings.certificateFontColor }
        : {}),
      certificateSignature: learningPathBody.certificateSignature ?? null,
    };
    const values: typeof learningPaths.$inferInsert = {
      title: buildJsonbField(body.language, body.title) as typeof learningPaths.$inferInsert.title,
      description: buildJsonbField(
        body.language,
        body.description,
      ) as typeof learningPaths.$inferInsert.description,
      authorId: currentUser.userId,
      baseLanguage: body.language,
      availableLocales: [body.language],
      settings,
    };

    if (body.thumbnailReference !== undefined) values.thumbnailReference = body.thumbnailReference;

    if (body.status !== undefined) values.status = body.status;

    if (body.includesCertificate !== undefined) {
      values.includesCertificate = body.includesCertificate;
    }

    if (body.sequenceEnabled !== undefined) values.sequenceEnabled = body.sequenceEnabled;

    return values;
  }

  private buildLearningPathFieldSearchCondition(
    fieldColumn: AnyPgColumn,
    searchPattern: string,
    language?: SupportedLanguages,
  ): SQL<unknown> {
    const localizedField = this.localizationService.getLocalizedSqlField(
      fieldColumn,
      language,
      learningPaths,
    );

    return sql`${localizedField} ILIKE ${searchPattern}`;
  }

  private buildLearningPathSearchCondition(
    searchQuery?: string,
    language?: SupportedLanguages,
  ): SQL<unknown> | undefined {
    const trimmedSearchQuery = searchQuery?.trim();

    if (!trimmedSearchQuery) return undefined;

    const searchPattern = `%${trimmedSearchQuery}%`;

    return or(
      this.buildLearningPathFieldSearchCondition(learningPaths.title, searchPattern, language),
      this.buildLearningPathFieldSearchCondition(
        learningPaths.description,
        searchPattern,
        language,
      ),
    );
  }

  async runInTransaction<T>(callback: (transaction: DatabasePg) => Promise<T>) {
    return this.db.transaction(callback);
  }

  findLearningPathById(id: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance.query.learningPaths.findFirst({
      where: eq(learningPaths.id, id),
    });
  }

  async findLocalizedLearningPathById(
    id: UUIDType,
    language?: SupportedLanguages,
    dbInstance: DatabasePg = this.db,
  ): Promise<LearningPathSchema | null> {
    const [learningPath] = await dbInstance
      .select({
        ...getTableColumns(learningPaths),
        title: this.localizationService.getLocalizedSqlField(
          learningPaths.title,
          language,
          learningPaths,
        ),
        description: this.localizationService.getLocalizedSqlField(
          learningPaths.description,
          language,
          learningPaths,
        ),
      })
      .from(learningPaths)
      .where(eq(learningPaths.id, id))
      .limit(1);

    return learningPath ?? null;
  }

  async getLearningPathActivitySnapshot(
    id: UUIDType,
    language?: SupportedLanguages,
    dbInstance: DatabasePg = this.db,
  ) {
    const [learningPath] = await dbInstance
      .select({
        id: learningPaths.id,
        title: this.localizationService.getLocalizedSqlField(
          learningPaths.title,
          language,
          learningPaths,
        ),
        description: this.localizationService.getLocalizedSqlField(
          learningPaths.description,
          language,
          learningPaths,
        ),
        status: learningPaths.status,
        authorId: learningPaths.authorId,
        sequenceEnabled: learningPaths.sequenceEnabled,
        includesCertificate: learningPaths.includesCertificate,
        baseLanguage: learningPaths.baseLanguage,
        availableLocales: learningPaths.availableLocales,
        settings: learningPaths.settings,
      })
      .from(learningPaths)
      .where(eq(learningPaths.id, id))
      .limit(1);

    return learningPath ?? null;
  }

  async getLearningPaths(query: LearningPathListQuery = {}, dbInstance: DatabasePg = this.db) {
    const {
      page = 1,
      perPage = DEFAULT_PAGE_SIZE,
      language,
      searchQuery,
      visibility,
      scopeCondition,
    } = query;

    const studentLearningPathJoinCondition =
      visibility && !visibility.canReadAll
        ? eq(studentLearningPaths.studentId, visibility.studentId)
        : sql`false`;

    const visibilityCondition = visibility?.canReadAll
      ? undefined
      : or(
          eq(learningPaths.status, LEARNING_PATH_STATUSES.PUBLISHED),
          isNotNull(studentLearningPaths.id),
          visibility?.canReadOwn ? eq(learningPaths.authorId, visibility.studentId) : undefined,
        );

    const searchCondition = this.buildLearningPathSearchCondition(searchQuery, language);
    const whereCondition = and(visibilityCondition, searchCondition, scopeCondition);

    const queriedLearningPaths = await dbInstance
      .select({
        ...getTableColumns(learningPaths),
        title: this.localizationService.getLocalizedSqlField(
          learningPaths.title,
          language,
          learningPaths,
        ),
        description: this.localizationService.getLocalizedSqlField(
          learningPaths.description,
          language,
          learningPaths,
        ),
      })
      .from(learningPaths)
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.learningPathId, learningPaths.id),
          studentLearningPathJoinCondition,
        ),
      )
      .where(whereCondition)
      .orderBy(asc(learningPaths.createdAt))
      .limit(perPage)
      .offset((page - 1) * perPage);

    const [{ totalItems }] = await dbInstance
      .select({ totalItems: count() })
      .from(learningPaths)
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.learningPathId, learningPaths.id),
          studentLearningPathJoinCondition,
        ),
      )
      .where(whereCondition);

    return {
      data: queriedLearningPaths,
      pagination: {
        totalItems,
        page,
        perPage,
      },
    };
  }

  async createLearningPath(
    body: CreateLearningPathBody,
    currentUser: CurrentUserType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [createdLearningPath] = await dbInstance
      .insert(learningPaths)
      .values(this.buildCreateLearningPathValues(body, currentUser))
      .returning();

    return createdLearningPath;
  }

  async updateLearningPath(
    id: UUIDType,
    updates: LearningPathUpdateData,
    dbInstance: DatabasePg = this.db,
  ) {
    const [updatedLearningPath] = await dbInstance
      .update(learningPaths)
      .set(updates)
      .where(eq(learningPaths.id, id))
      .returning();

    return updatedLearningPath;
  }

  deleteLearningPath(id: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance.delete(learningPaths).where(eq(learningPaths.id, id)).returning({
      id: learningPaths.id,
    });
  }

  async isLearningPathInScope(
    id: UUIDType,
    scopeCondition: SQL,
    dbInstance: DatabasePg = this.db,
  ): Promise<boolean> {
    const [learningPath] = await dbInstance
      .select({ id: learningPaths.id })
      .from(learningPaths)
      .where(and(eq(learningPaths.id, id), scopeCondition))
      .limit(1);

    return Boolean(learningPath);
  }
}
