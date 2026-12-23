import { Inject, Injectable } from "@nestjs/common";
import { MASTER_COURSE_EXPORT_SYNC_STATUSES } from "@repo/shared";
import { and, eq, ne } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { learningPathExports } from "src/storage/schema";

import type { UUIDType } from "src/common";

@Injectable()
export class LearningPathExportRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async getLearningPathExportsForManagingTenant(
    sourceTenantId: UUIDType,
    sourceLearningPathId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .select({
        id: learningPathExports.id,
        sourceTenantId: learningPathExports.sourceTenantId,
        sourceLearningPathId: learningPathExports.sourceLearningPathId,
        targetTenantId: learningPathExports.targetTenantId,
        targetLearningPathId: learningPathExports.targetLearningPathId,
        syncStatus: learningPathExports.syncStatus,
        lastSyncedAt: learningPathExports.lastSyncedAt,
      })
      .from(learningPathExports)
      .where(
        and(
          eq(learningPathExports.sourceTenantId, sourceTenantId),
          eq(learningPathExports.sourceLearningPathId, sourceLearningPathId),
        ),
      );
  }

  async getSyncableLearningPathExportsBySourcePath(
    sourceLearningPathId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .select()
      .from(learningPathExports)
      .where(
        and(
          eq(learningPathExports.sourceLearningPathId, sourceLearningPathId),
          ne(learningPathExports.syncStatus, MASTER_COURSE_EXPORT_SYNC_STATUSES.PAUSED),
        ),
      );
  }
}
