import { randomUUID } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { ENTITY_TYPES, MASTER_COURSE_ENTITY_TYPES } from "@repo/shared";
import { match } from "ts-pattern";

import {
  COURSE_TRANSFER_MODES,
  COURSE_TRANSFER_RESOURCE_GROUPS,
} from "src/course-transfer/course-transfer.constants";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import {
  getCopiedInternalReference,
  shouldSyncLesson,
} from "src/course-transfer/utils/course-transfer-graph.utils";
import {
  copiedLineage,
  mirroredLineage,
  countSyncedLessonsInChapter,
  omitCopiedRowFields,
  shouldCopyLesson,
} from "src/course-transfer/utils/course-transfer-materializer.utils";
import { CourseVersionService } from "src/course-versions/course-version.service";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { toJsonbBuildObject, toNullableJsonbBuildObject } from "src/utils/jsonb";

import { CourseTransferEntityMappingService } from "./course-transfer-entity-mapping.service";

import type { DatabasePg, UUIDType } from "src/common";
import type {
  DuplicateChaptersParams,
  DuplicateLessonsParams,
  LessonJsonbInsert,
  SyncChaptersParams,
  SyncLessonsParams,
  WithId,
} from "src/course-transfer/types/course-transfer-graph.types";

/** Copies a course's chapters and lessons, either kept in sync with the source or duplicated once. */
@Injectable()
export class CourseTransferStructureMaterializerService {
  constructor(
    private readonly courseTransferGraphRepository: CourseTransferGraphRepository,
    private readonly courseTransferEntityMappingService: CourseTransferEntityMappingService,
    private readonly courseVersionService: CourseVersionService,
  ) {}

  async syncChapters(params: SyncChaptersParams, transaction: DatabasePg) {
    const chapterMap = new Map<UUIDType, UUIDType>();
    const targetCourseVersionId = await this.courseVersionService.getAuthoringVersionId(
      params.targetCourseId,
      transaction,
    );

    for (const sourceChapter of params.sourceSnapshot.chapters) {
      const chapterValues = {
        title: toJsonbBuildObject(sourceChapter.title),
        courseId: params.targetCourseId,
        authorId: params.targetAuthorId,
        isFreemium: sourceChapter.isFreemium,
        displayOrder: sourceChapter.displayOrder,
        lessonCount: countSyncedLessonsInChapter(params.sourceSnapshot, sourceChapter.id),
        ...mirroredLineage(sourceChapter.lineageId),
      };

      const mappedId = await this.courseTransferEntityMappingService.resolveOrCreateMappedTargetId(
        params.entityMapScope,
        MASTER_COURSE_ENTITY_TYPES.CHAPTER,
        sourceChapter.id,
        () =>
          this.courseTransferGraphRepository.createTargetChapter({
            ...chapterValues,
            courseVersionId: targetCourseVersionId,
          }),
        transaction,
      );

      await this.courseTransferGraphRepository.updateTargetChapter(mappedId, chapterValues);

      chapterMap.set(sourceChapter.id, mappedId);
    }

    return chapterMap;
  }

  async duplicateChapters(params: DuplicateChaptersParams) {
    const chapterMap = new Map<UUIDType, UUIDType>();
    const targetCourseVersionId = await this.courseVersionService.getAuthoringVersionId(
      params.targetCourseId,
    );

    const targetChapters = params.sourceSnapshot.chapters.map((sourceChapter) => {
      const copiedLessonCount = match(params.mode)
        .with(COURSE_TRANSFER_MODES.DUPLICATE, () =>
          countSyncedLessonsInChapter(params.sourceSnapshot, sourceChapter.id),
        )
        .with(COURSE_TRANSFER_MODES.VERSION_DRAFT, () => sourceChapter.lessonCount)
        .exhaustive();

      const duplicatedChapterValues = omitCopiedRowFields(sourceChapter, [
        "id",
        "createdAt",
        "updatedAt",
        "courseId",
        "courseVersionId",
        "lineageId",
        "authorId",
        "tenantId",
      ] as const);

      const targetChapterId = randomUUID();
      chapterMap.set(sourceChapter.id, targetChapterId);

      return {
        ...duplicatedChapterValues,
        id: targetChapterId,
        title: toJsonbBuildObject(sourceChapter.title),
        ...copiedLineage(params.mode, sourceChapter.lineageId),
        courseId: params.targetCourseId,
        courseVersionId: targetCourseVersionId,
        authorId: params.targetAuthorId,
        lessonCount: copiedLessonCount,
      };
    });

    await this.courseTransferGraphRepository.createTargetChapters(targetChapters);

    return chapterMap;
  }

  /**
   * Mirrors the source lessons. A lesson that moved to another chapter takes its learners'
   * progress along, and both chapters are reported so their progress is recounted.
   */
  async syncLessons(params: SyncLessonsParams, transaction: DatabasePg) {
    const lessonMap = new Map<UUIDType, UUIDType>();
    const chapterIdsWithMovedLessons = new Set<UUIDType>();
    const previousLessonChapterIds =
      await this.courseTransferGraphRepository.findLessonChapterIdsOfCourse(params.targetCourseId);

    for (const sourceLesson of params.sourceSnapshot.lessons) {
      if (!shouldSyncLesson(sourceLesson)) continue;

      const mappedChapterId = params.chapterMap.get(sourceLesson.chapterId);
      if (!mappedChapterId) continue;

      const lessonValues = {
        chapterId: mappedChapterId,
        type: sourceLesson.type,
        title: toJsonbBuildObject(sourceLesson.title),
        description: toNullableJsonbBuildObject(sourceLesson.description),
        thresholdScore: sourceLesson.thresholdScore,
        attemptsLimit: sourceLesson.attemptsLimit,
        quizCooldownInHours: sourceLesson.quizCooldownInHours,
        displayOrder: sourceLesson.displayOrder,
        fileS3Key: getCopiedInternalReference(
          params.resourceCollection,
          COURSE_TRANSFER_RESOURCE_GROUPS.LESSONS,
          ENTITY_TYPES.LESSON,
          sourceLesson.id,
          "fileS3Key",
          sourceLesson.fileS3Key,
        ),
        fileType: sourceLesson.fileType,
        isExternal: sourceLesson.isExternal,
        ...mirroredLineage(sourceLesson.lineageId),
      };

      const mappedId = await this.courseTransferEntityMappingService.resolveOrCreateMappedTargetId(
        params.entityMapScope,
        MASTER_COURSE_ENTITY_TYPES.LESSON,
        sourceLesson.id,
        () => this.courseTransferGraphRepository.createTargetLesson(lessonValues),
        transaction,
      );

      await this.courseTransferGraphRepository.updateTargetLesson(mappedId, lessonValues);

      const previousChapterId = previousLessonChapterIds.get(mappedId);

      if (previousChapterId && previousChapterId !== mappedChapterId) {
        await this.courseTransferGraphRepository.moveLessonProgressToChapter(
          mappedId,
          mappedChapterId,
        );
        chapterIdsWithMovedLessons.add(previousChapterId).add(mappedChapterId);
      }

      lessonMap.set(sourceLesson.id, mappedId);
    }

    return { lessonMap, chapterIdsWithMovedLessons: [...chapterIdsWithMovedLessons] };
  }

  async duplicateLessons(params: DuplicateLessonsParams) {
    const lessonMap = new Map<UUIDType, UUIDType>();
    const targetLessons: WithId<LessonJsonbInsert>[] = [];
    const copiedLiveTrainingLessons: { sourceLessonId: UUIDType; targetLessonId: UUIDType }[] = [];

    for (const sourceLesson of params.sourceSnapshot.lessons) {
      if (!shouldCopyLesson(params.mode, sourceLesson)) continue;

      const mappedChapterId = params.chapterMap.get(sourceLesson.chapterId);
      if (!mappedChapterId) continue;

      const duplicatedLessonValues = omitCopiedRowFields(sourceLesson, [
        "id",
        "createdAt",
        "updatedAt",
        "chapterId",
        "lineageId",
        "tenantId",
      ] as const);

      const targetLessonId = randomUUID();
      lessonMap.set(sourceLesson.id, targetLessonId);
      targetLessons.push({
        ...duplicatedLessonValues,
        id: targetLessonId,
        ...copiedLineage(params.mode, sourceLesson.lineageId),
        chapterId: mappedChapterId,
        title: toJsonbBuildObject(sourceLesson.title),
        description: toNullableJsonbBuildObject(sourceLesson.description),
        fileS3Key: getCopiedInternalReference(
          params.resourceCollection,
          COURSE_TRANSFER_RESOURCE_GROUPS.LESSONS,
          ENTITY_TYPES.LESSON,
          sourceLesson.id,
          "fileS3Key",
          sourceLesson.fileS3Key,
        ),
      });

      if (sourceLesson.type === LESSON_TYPES.LIVE_TRAINING) {
        copiedLiveTrainingLessons.push({ sourceLessonId: sourceLesson.id, targetLessonId });
      }
    }

    await this.courseTransferGraphRepository.createTargetLessons(targetLessons);
    for (const { sourceLessonId, targetLessonId } of copiedLiveTrainingLessons) {
      await this.copyLiveTrainingLinks(sourceLessonId, targetLessonId);
    }

    return lessonMap;
  }

  /** A copied live training lesson keeps pointing at the same live training. */
  private async copyLiveTrainingLinks(sourceLessonId: UUIDType, targetLessonId: UUIDType) {
    const liveTrainingLinks =
      await this.courseTransferGraphRepository.findLiveLessonLinks(sourceLessonId);

    await this.courseTransferGraphRepository.insertLiveLessonLinks(
      liveTrainingLinks.map(({ liveTrainingId, liveTrainingLinkId, language }) => ({
        lessonId: targetLessonId,
        liveTrainingId,
        liveTrainingLinkId,
        language,
      })),
    );
  }
}
