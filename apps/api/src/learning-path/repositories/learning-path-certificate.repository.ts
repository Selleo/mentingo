import { randomUUID } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import { LEARNING_PATH_CERTIFICATE_STATUSES, type SupportedLanguages } from "@repo/shared";
import { and, eq, getTableColumns, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { learningPathCertificates, learningPaths, tenants, users } from "src/storage/schema";

import type { UUIDType } from "src/common";

@Injectable()
export class LearningPathCertificateRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async findLearningPathCertificateByUserAndPath(
    userId: UUIDType,
    learningPathId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [certificate] = await dbInstance
      .select()
      .from(learningPathCertificates)
      .where(
        and(
          eq(learningPathCertificates.userId, userId),
          eq(learningPathCertificates.learningPathId, learningPathId),
        ),
      )
      .limit(1);

    return certificate;
  }

  async findLearningPathCertificateById(
    userId: UUIDType,
    certificateId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [certificate] = await dbInstance
      .select()
      .from(learningPathCertificates)
      .where(
        and(
          eq(learningPathCertificates.id, certificateId),
          eq(learningPathCertificates.userId, userId),
        ),
      )
      .limit(1);

    return certificate;
  }

  async findLearningPathCertificateByIdForRender(
    userId: UUIDType,
    certificateId: UUIDType,
    language?: SupportedLanguages,
    dbInstance: DatabasePg = this.db,
  ) {
    const [certificate] = await dbInstance
      .select({
        ...getTableColumns(learningPathCertificates),
        fullName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        pathTitle: this.localizationService.getLocalizedSqlField(
          learningPaths.title,
          language,
          learningPaths,
        ),
        certificateSignature: sql<string | null>`
          ${learningPaths.settings} ->> 'certificateSignature'
        `,
        certificateFontColor: sql<string | null>`
          ${learningPaths.settings} ->> 'certificateFontColor'
        `,
      })
      .from(learningPathCertificates)
      .innerJoin(users, eq(users.id, learningPathCertificates.userId))
      .innerJoin(learningPaths, eq(learningPaths.id, learningPathCertificates.learningPathId))
      .where(
        and(
          eq(learningPathCertificates.id, certificateId),
          eq(learningPathCertificates.userId, userId),
        ),
      )
      .limit(1);

    return certificate;
  }

  async findPublicLearningPathCertificateById(
    certificateId: UUIDType,
    language?: SupportedLanguages,
    dbInstance: DatabasePg = this.db,
  ) {
    const [certificate] = await dbInstance
      .select({
        ...getTableColumns(learningPathCertificates),
        tenantHost: tenants.host,
        tenantName: tenants.name,
        fullName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        pathTitle: this.localizationService.getLocalizedSqlField(
          learningPaths.title,
          language,
          learningPaths,
        ),
        certificateSignature: sql<string | null>`
          ${learningPaths.settings} ->> 'certificateSignature'
        `,
        certificateFontColor: sql<string | null>`
          ${learningPaths.settings} ->> 'certificateFontColor'
        `,
      })
      .from(learningPathCertificates)
      .innerJoin(users, eq(users.id, learningPathCertificates.userId))
      .innerJoin(learningPaths, eq(learningPaths.id, learningPathCertificates.learningPathId))
      .innerJoin(tenants, eq(tenants.id, learningPathCertificates.tenantId))
      .where(eq(learningPathCertificates.id, certificateId))
      .limit(1);

    return certificate;
  }

  /** Returns the certificate's persistent share token, creating it on first share. */
  async issueLearningPathCertificateShareToken(certificateId: UUIDType): Promise<string | null> {
    const token = randomUUID();
    const [certificate] = await this.db
      .update(learningPathCertificates)
      .set({ shareToken: sql`COALESCE(${learningPathCertificates.shareToken}, ${token}::uuid)` })
      .where(eq(learningPathCertificates.id, certificateId))
      .returning({ shareToken: learningPathCertificates.shareToken });
    return certificate?.shareToken ?? null;
  }

  async findLearningPathCertificateIdByShareToken(token: string): Promise<string | undefined> {
    const [certificate] = await this.dbAdmin
      .select({ id: learningPathCertificates.id })
      .from(learningPathCertificates)
      .where(eq(learningPathCertificates.shareToken, token))
      .limit(1);
    return certificate?.id;
  }

  async createLearningPathCertificate(
    userId: UUIDType,
    learningPathId: UUIDType,
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [certificate] = await dbInstance
      .insert(learningPathCertificates)
      .values({
        userId,
        learningPathId,
        tenantId,
        status: LEARNING_PATH_CERTIFICATE_STATUSES.ACTIVE,
      })
      .returning();

    return certificate;
  }
}
