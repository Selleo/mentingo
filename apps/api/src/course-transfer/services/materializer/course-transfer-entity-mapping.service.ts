import { Injectable } from "@nestjs/common";
import { MASTER_COURSE_ENTITY_TYPES, type MasterCourseEntityType } from "@repo/shared";

import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import {
  assessmentQuestionChoiceOptions,
  assessmentQuestions,
  chapters,
  lessons,
} from "src/storage/schema";

import type { DatabasePg, UUIDType } from "src/common";
import type { CourseTransferEntityMapScope } from "src/course-transfer/course-transfer.types";
import type {
  CourseTransferEntityMapping,
  CourseTransferMirroredEntityTable,
  SourceSnapshot,
} from "src/course-transfer/types/course-transfer-graph.types";

@Injectable()
export class CourseTransferEntityMappingService {
  constructor(private readonly courseTransferGraphRepository: CourseTransferGraphRepository) {}

  /** Returns the destination entity already mapped to the source entity, creating and mapping one when missing. */
  async resolveOrCreateMappedTargetId(
    entityMapScope: CourseTransferEntityMapScope,
    entityType: MasterCourseEntityType,
    sourceEntityId: UUIDType,
    create: () => Promise<UUIDType>,
    transaction: DatabasePg,
  ): Promise<UUIDType> {
    const existingTargetEntityId = await this.courseTransferGraphRepository.getMappedTargetEntityId(
      entityMapScope,
      entityType,
      sourceEntityId,
      transaction,
    );

    if (existingTargetEntityId) return existingTargetEntityId;

    const targetEntityId = await create();
    await this.courseTransferGraphRepository.upsertMap(
      entityMapScope,
      entityType,
      sourceEntityId,
      targetEntityId,
      transaction,
    );
    return targetEntityId;
  }

  async cleanupMissingMirroredEntities(
    entityMapScope: CourseTransferEntityMapScope,
    sourceSnapshot: SourceSnapshot,
    transaction: DatabasePg,
  ) {
    const removedChapterMappings = await this.cleanupMissingMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.CHAPTER,
      sourceSnapshot.chapters.map((item) => item.id),
      chapters,
      transaction,
    );
    const removedLessonMappings = await this.findMissingMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.LESSON,
      sourceSnapshot.lessons.map((item) => item.id),
      transaction,
    );
    const chapterIdsWithRemovedLessons =
      await this.courseTransferGraphRepository.findChapterIdsOfLessons(
        removedLessonMappings.map((mapping) => mapping.targetEntityId),
      );
    await this.deleteMappings(entityMapScope, removedLessonMappings, lessons, transaction);
    await this.cleanupMissingMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.QUESTION,
      sourceSnapshot.questions.map((item) => item.id),
      assessmentQuestions,
      transaction,
    );
    await this.cleanupMissingMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.OPTION,
      sourceSnapshot.options.map((item) => item.id),
      assessmentQuestionChoiceOptions,
      transaction,
    );

    return {
      hasRemovedChapters: removedChapterMappings.length > 0,
      chapterIdsWithRemovedLessons,
    };
  }

  /** Deletes mapped destination entities, and their mappings, whose source entity no longer exists. */
  async cleanupMissingMappings(
    entityMapScope: CourseTransferEntityMapScope,
    entityType: MasterCourseEntityType,
    sourceIds: UUIDType[],
    targetTable: CourseTransferMirroredEntityTable,
    transaction: DatabasePg,
  ) {
    const missingMappings = await this.findMissingMappings(
      entityMapScope,
      entityType,
      sourceIds,
      transaction,
    );

    await this.deleteMappings(entityMapScope, missingMappings, targetTable, transaction);

    return missingMappings;
  }

  /** Mappings whose source entity no longer exists in the source course. */
  private async findMissingMappings(
    entityMapScope: CourseTransferEntityMapScope,
    entityType: MasterCourseEntityType,
    sourceIds: UUIDType[],
    transaction: DatabasePg,
  ) {
    const mappings = await this.courseTransferGraphRepository.getMappings(
      entityMapScope,
      entityType,
      transaction,
    );

    return mappings.filter((mapping) => !sourceIds.includes(mapping.sourceEntityId));
  }

  /** Deletes the mapped target entities together with their mappings. */
  private async deleteMappings(
    entityMapScope: CourseTransferEntityMapScope,
    mappingsToDelete: CourseTransferEntityMapping[],
    targetTable: CourseTransferMirroredEntityTable,
    transaction: DatabasePg,
  ) {
    if (!mappingsToDelete.length) return;

    const targetIds = mappingsToDelete.map((item) => item.targetEntityId);
    if (targetTable === lessons) {
      await this.courseTransferGraphRepository.deleteLessonScormPackages(targetIds);
    }
    await this.courseTransferGraphRepository.deleteMappedEntities(targetTable, targetIds);
    await this.courseTransferGraphRepository.deleteMappingsByIds(
      entityMapScope,
      mappingsToDelete.map((item) => item.id),
      transaction,
    );
  }
}
