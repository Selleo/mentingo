import { BadRequestException, Injectable } from "@nestjs/common";
import { COURSE_ORIGIN_TYPES, LEARNING_PATH_ENTITY_TYPES } from "@repo/shared";
import { v5 as uuidv5 } from "uuid";

import { buildJsonbFieldWithMultipleEntries } from "src/common/helpers/sqlHelpers";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import { LEARNING_PATH_ERRORS } from "src/learning-path/constants/learning-path.errors";
import { LearningPathExportAppliedEvent } from "src/learning-path/events/learning-path-export-applied.event";
import { OutboxPublisher } from "src/outbox/outbox.publisher";

import type { DatabasePg, UUIDType } from "src/common";
import type { CourseTransferMaterializeLearningPathInput } from "src/course-transfer/types/course-transfer-graph.types";
import type { learningPaths } from "src/storage/schema";

@Injectable()
export class CourseTransferLearningPathMaterializerService {
  constructor(
    private readonly courseTransferGraphRepository: CourseTransferGraphRepository,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  /** Saves a learning path whose courses were already transferred into the destination tenant. */
  async syncLearningPath(
    input: CourseTransferMaterializeLearningPathInput,
    transaction: DatabasePg,
  ): Promise<UUIDType> {
    const { learningPath } = input.snapshot;
    const existingTarget = await this.findTargetLearningPath(input, transaction);
    const targetAuthor =
      await this.courseTransferGraphRepository.findLearningPathTargetAuthor(transaction);
    if (!targetAuthor) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.EXPORT_TARGET_AUTHOR_MISSING);
    }

    const targetValues = {
      title: buildJsonbFieldWithMultipleEntries(
        learningPath.title,
      ) as typeof learningPaths.$inferInsert.title,
      description: buildJsonbFieldWithMultipleEntries(
        learningPath.description,
      ) as typeof learningPaths.$inferInsert.description,
      thumbnailReference: learningPath.thumbnailReference,
      status: existingTarget?.status ?? learningPath.status,
      includesCertificate: learningPath.includesCertificate,
      settings: learningPath.settings,
      sequenceEnabled: learningPath.sequenceEnabled,
      authorId: existingTarget?.authorId ?? targetAuthor.id,
      originType: COURSE_ORIGIN_TYPES.EXPORTED,
      sourceLearningPathId: learningPath.id,
      sourceTenantId: input.sourceTenantId,
      baseLanguage: learningPath.baseLanguage,
      availableLocales: learningPath.availableLocales,
      tenantId: input.targetTenantId,
    } as const;

    const targetLearningPathId =
      existingTarget?.id ?? (uuidv5("learning-path-target", input.exportId) as UUIDType);
    if (existingTarget) {
      await this.courseTransferGraphRepository.updateTargetLearningPath(
        targetLearningPathId,
        targetValues,
        transaction,
      );
    } else {
      await this.courseTransferGraphRepository.createTargetLearningPath(
        { ...targetValues, id: targetLearningPathId },
        transaction,
      );
    }

    await this.courseTransferGraphRepository.deleteLearningPathCourses(
      targetLearningPathId,
      transaction,
    );
    await this.courseTransferGraphRepository.insertLearningPathCourses(
      input.courses.map(({ targetCourseId }, index) => ({
        learningPathId: targetLearningPathId,
        courseId: targetCourseId,
        displayOrder: index + 1,
        tenantId: input.targetTenantId,
      })),
      transaction,
    );
    for (const { sourceCourseId, targetCourseId } of input.courses) {
      await this.courseTransferGraphRepository.upsertLearningPathEntityMap(
        input.exportId,
        LEARNING_PATH_ENTITY_TYPES.COURSE,
        sourceCourseId,
        targetCourseId,
        transaction,
      );
    }

    await this.outboxPublisher.publish(
      new LearningPathExportAppliedEvent({
        tenantId: input.targetTenantId,
        learningPathId: targetLearningPathId,
      }),
      transaction,
    );

    return targetLearningPathId;
  }

  private async findTargetLearningPath(
    input: CourseTransferMaterializeLearningPathInput,
    transaction: DatabasePg,
  ) {
    const linkedTargetId =
      await this.courseTransferGraphRepository.findLearningPathTargetIdByExportId(
        input.exportId,
        transaction,
      );
    const linkedTarget = linkedTargetId
      ? await this.courseTransferGraphRepository.findLearningPathById(linkedTargetId, transaction)
      : undefined;
    if (linkedTarget) return linkedTarget;

    // Recover target paths created by older workers before the export link was saved.
    return this.courseTransferGraphRepository.findOldestExportedLearningPath(
      input.sourceTenantId,
      input.snapshot.learningPath.id,
      input.targetTenantId,
      transaction,
    );
  }
}
