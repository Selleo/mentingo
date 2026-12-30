import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  COURSE_ORIGIN_TYPES,
  COURSE_STATUSES,
  COURSE_TYPE,
  ENTITY_TYPES,
  MASTER_COURSE_ENTITY_TYPES,
} from "@repo/shared";
import { match } from "ts-pattern";
import { v5 as uuidv5 } from "uuid";

import {
  COURSE_TRANSFER_ENTITY_MAP_SCOPES,
  COURSE_TRANSFER_MODES,
  COURSE_TRANSFER_RESOURCE_GROUPS,
  TARGET_VERSION_SYNC_MODES,
} from "src/course-transfer/course-transfer.constants";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import {
  getCopiedInternalReference,
  normalizeCourseSettings,
} from "src/course-transfer/utils/course-transfer-graph.utils";
import {
  applyCopiedCourseSettingsReferences,
  getCopiedDetailIds,
  omitCopiedRowFields,
} from "src/course-transfer/utils/course-transfer-materializer.utils";
import { INITIAL_COURSE_VERSION_NUMBER } from "src/course-versions/course-version.constants";
import { CourseVersionRepository } from "src/course-versions/course-version.repository";
import { CourseVersionService } from "src/course-versions/course-version.service";
import { CourseDurationService } from "src/courses/duration/course-duration.service";
import { CourseProgressRecountRequestedEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { toJsonbBuildObject, toNullableJsonbBuildObject } from "src/utils/jsonb";

import { CourseTransferAiMentorMaterializerService } from "./materializer/course-transfer-ai-mentor-materializer.service";
import { CourseTransferAssessmentMaterializerService } from "./materializer/course-transfer-assessment-materializer.service";
import { CourseTransferEntityMappingService } from "./materializer/course-transfer-entity-mapping.service";
import { CourseTransferResourceMaterializerService } from "./materializer/course-transfer-resource-materializer.service";
import { CourseTransferScormMaterializerService } from "./materializer/course-transfer-scorm-materializer.service";
import { CourseTransferStructureMaterializerService } from "./materializer/course-transfer-structure-materializer.service";

import type { DatabasePg, UUIDType } from "src/common";
import type {
  CourseTransferArchiveSyncPolicy,
  CourseTransferContentCopy,
  CourseTransferCopyContentResult,
  CourseTransferCopyCourseResult,
  CourseTransferDuplicatePolicy,
  CourseTransferRelationship,
  CourseTransferSyncPolicy,
  CourseTransferVersionDraftPolicy,
  TargetVersionSyncPlan,
} from "src/course-transfer/course-transfer.types";
import type {
  CourseSelect,
  CourseTransferMirrorCourseOptions,
  CourseTransferProgressRecountRequest,
  CourseTransferMirroredCourse,
  CourseTransferPreparedCourse,
  CreateTargetCourseFromSourceParams,
  SourceSnapshot,
  UpdateTargetCourseFromSourceParams,
} from "src/course-transfer/types/course-transfer-graph.types";

/**
 * Writes a prepared course snapshot into its destination course, either mirrored (kept in sync
 * with the source through entity maps) or duplicated once. Each part of the course graph is copied
 * by its own materializer, in dependency order: structure, assessments, AI mentors, SCORM, resources.
 */
@Injectable()
export class CourseTransferMaterializerService {
  constructor(
    private readonly courseTransferGraphRepository: CourseTransferGraphRepository,
    private readonly courseDurationService: CourseDurationService,
    private readonly courseTransferEntityMappingService: CourseTransferEntityMappingService,
    private readonly courseTransferStructureMaterializerService: CourseTransferStructureMaterializerService,
    private readonly courseTransferAssessmentMaterializerService: CourseTransferAssessmentMaterializerService,
    private readonly courseTransferAiMentorMaterializerService: CourseTransferAiMentorMaterializerService,
    private readonly courseTransferScormMaterializerService: CourseTransferScormMaterializerService,
    private readonly courseTransferResourceMaterializerService: CourseTransferResourceMaterializerService,
    private readonly courseVersionService: CourseVersionService,
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  /**
   * Mirrors a prepared course into its tracked destination course.
   */
  async syncCourse(
    prepared: CourseTransferPreparedCourse,
    policy: CourseTransferSyncPolicy,
    transaction: DatabasePg,
  ): Promise<UUIDType> {
    const targetAuthor = await this.courseTransferGraphRepository.findTargetAuthor();

    if (!targetAuthor) throw new BadRequestException("masterCourse.error.targetAuthorMissing");

    const versionSyncPlan = await this.planTargetVersionSync(prepared, policy, transaction);
    const { courseId } = await this.mirrorCourse(
      prepared,
      {
        entityMapScope: {
          kind: COURSE_TRANSFER_ENTITY_MAP_SCOPES.EXPORT,
          exportId: policy.exportId,
        },
        targetAuthorId: targetAuthor.id,
        linksToSource: true,
      },
      transaction,
    );
    await this.completeTargetVersionSync(courseId, versionSyncPlan, targetAuthor.id);

    return courseId;
  }

  /**
   * A new source version becomes a new version of the receiving course once its learners have
   * started, so they finish the version they began. The receiving course gets an empty draft and
   * the sync builds its content from scratch over the same resources; otherwise, as for wording fixes, the sync updates in place.
   */
  private async planTargetVersionSync(
    prepared: CourseTransferPreparedCourse,
    policy: CourseTransferSyncPolicy,
    transaction: DatabasePg,
  ): Promise<TargetVersionSyncPlan> {
    const sourceCourseVersionId = prepared.snapshot.courseVersionId ?? null;
    const inPlace = {
      mode: TARGET_VERSION_SYNC_MODES.IN_PLACE,
      sourceCourseVersionId,
    } as const;
    const targetCourse = await this.courseTransferGraphRepository.findCourseByIdInTenant(
      prepared.destination.courseId,
    );
    if (!sourceCourseVersionId || !targetCourse) return inPlace;

    const currentVersion = await this.courseVersionRepository.findLatestPublishedVersion(
      targetCourse.id,
    );
    const sourcePublishedNewVersion = this.sourcePublishedNewVersion(
      currentVersion?.sourceCourseVersionId ?? null,
      prepared.snapshot,
    );
    if (!currentVersion || currentVersion.major === null || !sourcePublishedNewVersion) {
      return inPlace;
    }

    const learnersKeepTheirVersion =
      targetCourse.courseType !== COURSE_TYPE.SCORM &&
      (await this.courseVersionRepository.hasStartedLearnerRuns(currentVersion.id));
    if (!learnersKeepTheirVersion) return inPlace;

    await this.courseVersionRepository.lockCourseLearningWrites(targetCourse.id);
    const draftVersion = await this.courseVersionRepository.insertDraftVersion(targetCourse.id);
    await this.courseTransferGraphRepository.clearExportContentMappings(
      policy.exportId,
      transaction,
    );

    return {
      mode: TARGET_VERSION_SYNC_MODES.NEW_VERSION,
      sourceCourseVersionId,
      draftVersionId: draftVersion.id,
      previousMajor: currentVersion.major,
    };
  }

  /**
   * Whether the source moved to a version the receiving course does not mirror yet. A receiving
   * course synced before versioning records no source version; it mirrors the source's first
   * version, so any later major version is new to it.
   */
  private sourcePublishedNewVersion(
    mirroredSourceVersionId: UUIDType | null,
    snapshot: CourseTransferPreparedCourse["snapshot"],
  ) {
    return match(mirroredSourceVersionId)
      .with(
        null,
        () =>
          (snapshot.courseVersionMajor ?? INITIAL_COURSE_VERSION_NUMBER.MAJOR) >
          INITIAL_COURSE_VERSION_NUMBER.MAJOR,
      )
      .otherwise((sourceVersionId) => sourceVersionId !== snapshot.courseVersionId);
  }

  private async completeTargetVersionSync(
    courseId: UUIDType,
    versionSyncPlan: TargetVersionSyncPlan,
    targetAuthorId: UUIDType,
  ) {
    await match(versionSyncPlan)
      .with({ mode: TARGET_VERSION_SYNC_MODES.IN_PLACE }, async ({ sourceCourseVersionId }) => {
        if (!sourceCourseVersionId) return;

        const currentVersionId =
          await this.courseVersionService.getCurrentPublishedVersionId(courseId);
        await this.courseVersionRepository.updateSourceCourseVersionId(
          currentVersionId,
          sourceCourseVersionId,
        );
      })
      .with(
        { mode: TARGET_VERSION_SYNC_MODES.NEW_VERSION },
        async ({ draftVersionId, previousMajor, sourceCourseVersionId }) => {
          await this.courseVersionRepository.publishDraftVersion({
            versionId: draftVersionId,
            major: previousMajor + 1,
            publishedById: targetAuthorId,
          });
          await this.courseVersionRepository.updateSourceCourseVersionId(
            draftVersionId,
            sourceCourseVersionId,
          );
          await this.courseVersionRepository.moveUnstartedRunsToVersion(courseId, draftVersionId);
          await this.courseVersionRepository.refreshCourseChapterCount(courseId);
          await this.courseDurationService.refreshCourseDurationEstimates(courseId);
        },
      )
      .exhaustive();
  }

  async syncArchiveCourse(
    prepared: CourseTransferPreparedCourse,
    policy: CourseTransferArchiveSyncPolicy,
    transaction: DatabasePg,
  ): Promise<CourseTransferCopyCourseResult> {
    const targetCourse = await this.findDuplicateDestination(prepared.destination.courseId);
    const { chapterMap, lessonMap } = await this.mirrorCourse(
      prepared,
      {
        entityMapScope: {
          kind: COURSE_TRANSFER_ENTITY_MAP_SCOPES.ARCHIVE_COURSE,
          courseId: targetCourse.id,
        },
        targetAuthorId: policy.actorId,
        linksToSource: false,
        uploadedResourceIdsByFileKey: policy.uploadedResourceIdsByFileKey,
      },
      transaction,
    );

    return { chapterMap, lessonMap };
  }

  async findDuplicateDestination(courseId: UUIDType) {
    const targetCourse = await this.courseTransferGraphRepository.findCourseByIdInTenant(courseId);
    if (!targetCourse) throw new NotFoundException("courseDuplication.error.targetCourseNotFound");

    return targetCourse;
  }

  /** Copies a prepared course once into an existing draft course in the current tenant. */
  async duplicateCourse(
    prepared: CourseTransferPreparedCourse,
    policy: CourseTransferDuplicatePolicy,
    targetCourse: CourseSelect,
  ): Promise<CourseTransferCopyCourseResult> {
    const { snapshot: sourceSnapshot, resourceCollection } = prepared;
    const targetCourseId = prepared.destination.courseId;

    const sourceCourseSettings = normalizeCourseSettings(sourceSnapshot.course.settings);

    const copiedCourseSettings = applyCopiedCourseSettingsReferences(
      sourceCourseSettings,
      sourceSnapshot.course.id,
      resourceCollection,
    );
    const duplicatedCourseValues = omitCopiedRowFields(sourceSnapshot.course, [
      "id",
      "shortId",
      "createdAt",
      "updatedAt",
      "tenantId",
      "originalId",
    ] as const);

    await this.courseTransferGraphRepository.updateTargetCourse(targetCourseId, {
      ...duplicatedCourseValues,
      authorMetadata: toNullableJsonbBuildObject(duplicatedCourseValues.authorMetadata),
      title: toJsonbBuildObject(targetCourse.title),
      description: toJsonbBuildObject(sourceSnapshot.course.description),
      learningOutcomes: toJsonbBuildObject(duplicatedCourseValues.learningOutcomes),
      durationEstimates: toJsonbBuildObject(duplicatedCourseValues.durationEstimates),
      thumbnailS3Key: getCopiedInternalReference(
        resourceCollection,
        COURSE_TRANSFER_RESOURCE_GROUPS.COURSES,
        ENTITY_TYPES.COURSE,
        sourceSnapshot.course.id,
        "thumbnailS3Key",
        sourceSnapshot.course.thumbnailS3Key,
      ),
      status: COURSE_STATUSES.DRAFT,
      hasCertificate: sourceSnapshot.course.hasCertificate,
      priceInCents: 0,
      currency: policy.targetCurrency ?? sourceSnapshot.course.currency,
      chapterCount: sourceSnapshot.course.chapterCount,
      courseType: sourceSnapshot.course.courseType,
      authorId: policy.actorId,
      categoryId: policy.targetCategoryId ?? sourceSnapshot.course.categoryId,
      stripeProductId: null,
      stripePriceId: null,
      settings: toJsonbBuildObject(copiedCourseSettings),
      baseLanguage: sourceSnapshot.course.baseLanguage,
      availableLocales: sourceSnapshot.course.availableLocales,
      originType: COURSE_ORIGIN_TYPES.REGULAR,
      sourceCourseId: null,
      sourceTenantId: null,
    });

    const { chapterMap, lessonMap } = await this.copySourceContent(prepared, {
      mode: policy.mode,
      actorId: policy.actorId,
      uploadedResourceIdsByFileKey: policy.uploadedResourceIdsByFileKey,
    });

    await this.courseTransferGraphRepository.updateTargetCourseChapterCount(
      targetCourseId,
      sourceSnapshot.chapters.length,
    );

    await this.courseDurationService.refreshCourseDurationEstimates(targetCourseId);
    return { chapterMap, lessonMap };
  }

  /**
   * Copies the published version of a course into its new draft version: chapters and lessons
   * keep their lineage, resources and AI mentor documents are shared rather than copied, and the
   * course row is untouched.
   */
  async copyPublishedVersionIntoDraft(
    prepared: CourseTransferPreparedCourse,
    policy: CourseTransferVersionDraftPolicy,
  ): Promise<CourseTransferCopyContentResult> {
    return this.copySourceContent(prepared, { mode: policy.mode, actorId: policy.actorId });
  }

  /** Copies a prepared course's chapters, lessons and lesson content into the target course. */
  private async copySourceContent(
    prepared: CourseTransferPreparedCourse,
    { mode, actorId, uploadedResourceIdsByFileKey }: CourseTransferContentCopy,
  ): Promise<CourseTransferCopyContentResult> {
    const { snapshot: sourceSnapshot, resourceCollection, scormPackages } = prepared;
    const targetCourseId = prepared.destination.courseId;
    const tenantId = prepared.destination.tenantId;
    const tenantHost = prepared.destination.host;

    const chapterMap = await this.courseTransferStructureMaterializerService.duplicateChapters({
      mode,
      sourceSnapshot,
      targetCourseId,
      targetAuthorId: actorId,
    });

    const lessonMap = await this.courseTransferStructureMaterializerService.duplicateLessons({
      mode,
      sourceSnapshot,
      chapterMap,
      resourceCollection,
    });

    const questionMap = await this.courseTransferAssessmentMaterializerService.duplicateQuestions({
      mode,
      sourceSnapshot,
      lessonMap,
      targetAuthorId: actorId,
      resourceCollection,
    });

    const optionMap = await this.courseTransferAssessmentMaterializerService.duplicateOptions({
      sourceSnapshot,
      questionMap,
    });
    const blankMap =
      await this.courseTransferAssessmentMaterializerService.syncAssessmentQuestionDetails({
        sourceSnapshot,
        questionMap,
        targetCourseId,
      });
    await this.courseTransferAssessmentMaterializerService.syncAssessmentFeedbackRanges({
      sourceSnapshot,
      lessonMap,
      targetCourseId,
    });

    await this.courseTransferAiMentorMaterializerService.syncLessonAiMentors({
      sourceSnapshot,
      lessonMap,
      resourceCollection,
      targetTenantId: tenantId,
      sharesSourceDocuments: mode === COURSE_TRANSFER_MODES.VERSION_DRAFT,
    });
    await this.courseTransferScormMaterializerService.syncScormPackages({
      scormPackages,
      sourceSnapshot,
      lessonMap,
      targetCourseId,
    });

    const resourceMap = await match(mode)
      .with(COURSE_TRANSFER_MODES.DUPLICATE, () =>
        this.courseTransferResourceMaterializerService.duplicateResources({
          lessonMap,
          questionMap,
          targetCourseId,
          targetTenantId: tenantId,
          targetAuthorId: actorId,
          resourceCollection,
          uploadedResourceIdsByFileKey,
        }),
      )
      .with(COURSE_TRANSFER_MODES.VERSION_DRAFT, () =>
        this.courseTransferResourceMaterializerService.linkSourceResources({
          lessonMap,
          questionMap,
          targetCourseId,
          resourceCollection,
        }),
      )
      .exhaustive();

    await this.courseTransferResourceMaterializerService.syncLessonResourceReferences({
      sourceSnapshot,
      lessonMap,
      resourceCollection,
      targetTenantHost: tenantHost,
    });

    await this.courseTransferAssessmentMaterializerService.syncFillInTheBlanksQuestionReferences({
      sourceSnapshot,
      questionMap,
      optionMap,
      blankMap,
      repairsUnknownMarkers: mode !== COURSE_TRANSFER_MODES.VERSION_DRAFT,
    });

    const copiedIds = new Map([
      ...chapterMap,
      ...lessonMap,
      ...questionMap,
      ...optionMap,
      ...resourceMap,
      ...getCopiedDetailIds(sourceSnapshot, targetCourseId),
    ]);

    return { chapterMap, lessonMap, copiedIds };
  }

  async resolveSyncTargetCourseId(
    relationship: CourseTransferRelationship,
    sourceCourseId: UUIDType,
  ): Promise<UUIDType> {
    if (relationship.targetId) return relationship.targetId;

    const mappedTargetCourseId = await this.courseTransferGraphRepository.getMappedTargetEntityId(
      { kind: COURSE_TRANSFER_ENTITY_MAP_SCOPES.EXPORT, exportId: relationship.id },
      MASTER_COURSE_ENTITY_TYPES.COURSE,
      sourceCourseId,
    );

    if (mappedTargetCourseId) return mappedTargetCourseId;

    return uuidv5(relationship.id, relationship.targetTenantId) as UUIDType;
  }

  private async mirrorCourse(
    prepared: CourseTransferPreparedCourse,
    options: CourseTransferMirrorCourseOptions,
    transaction: DatabasePg,
  ): Promise<CourseTransferMirroredCourse> {
    const { snapshot: sourceSnapshot, resourceCollection, scormPackages } = prepared;
    const { entityMapScope, targetAuthorId } = options;
    const targetCourseId = await this.saveMirroredTargetCourse(prepared, options, transaction);
    const targetTenantId = prepared.destination.tenantId;
    const sourceLanguage = sourceSnapshot.course.baseLanguage;

    const chapterMap = await this.courseTransferStructureMaterializerService.syncChapters(
      { entityMapScope, sourceLanguage, sourceSnapshot, targetCourseId, targetAuthorId },
      transaction,
    );

    const { lessonMap, chapterIdsWithMovedLessons } =
      await this.courseTransferStructureMaterializerService.syncLessons(
        {
          entityMapScope,
          sourceLanguage,
          sourceSnapshot,
          targetCourseId,
          chapterMap,
          resourceCollection,
        },
        transaction,
      );

    const questionMap = await this.courseTransferAssessmentMaterializerService.syncQuestions(
      {
        entityMapScope,
        sourceLanguage,
        sourceSnapshot,
        lessonMap,
        targetAuthorId,
        resourceCollection,
      },
      transaction,
    );

    const optionMap = await this.courseTransferAssessmentMaterializerService.syncOptions(
      { entityMapScope, sourceLanguage, sourceSnapshot, questionMap },
      transaction,
    );
    const blankMap =
      await this.courseTransferAssessmentMaterializerService.syncAssessmentQuestionDetails({
        sourceSnapshot,
        questionMap,
        targetCourseId,
      });
    await this.courseTransferAssessmentMaterializerService.syncAssessmentFeedbackRanges({
      sourceSnapshot,
      lessonMap,
      targetCourseId,
    });

    await this.courseTransferAiMentorMaterializerService.syncLessonAiMentors({
      sourceSnapshot,
      lessonMap,
      resourceCollection,
      targetTenantId,
      sharesSourceDocuments: false,
    });
    await this.courseTransferScormMaterializerService.syncScormPackages({
      scormPackages,
      sourceSnapshot,
      lessonMap,
      targetCourseId,
    });

    await this.courseTransferResourceMaterializerService.syncResources(
      {
        entityMapScope,
        lessonMap,
        questionMap,
        targetCourseId,
        targetTenantId,
        targetAuthorId,
        resourceCollection,
        uploadedResourceIdsByFileKey: options.uploadedResourceIdsByFileKey,
      },
      transaction,
    );

    await this.courseTransferResourceMaterializerService.syncLessonResourceReferences({
      sourceSnapshot,
      lessonMap,
      resourceCollection,
      targetTenantHost: prepared.destination.host,
    });

    await this.courseTransferAssessmentMaterializerService.syncFillInTheBlanksQuestionReferences({
      sourceSnapshot,
      questionMap,
      optionMap,
      blankMap,
      repairsUnknownMarkers: true,
    });

    const removedContent =
      await this.courseTransferEntityMappingService.cleanupMissingMirroredEntities(
        entityMapScope,
        sourceSnapshot,
        transaction,
      );
    await this.courseTransferResourceMaterializerService.deleteUnusedMirroredResources(
      entityMapScope,
      resourceCollection,
      transaction,
    );

    await this.courseTransferGraphRepository.updateTargetCourseChapterCount(
      targetCourseId,
      sourceSnapshot.chapters.length,
    );

    await this.requestProgressRecounts(
      {
        courseId: targetCourseId,
        actorId: targetAuthorId,
        chapterIdsWithMovedLessons,
        ...removedContent,
      },
      transaction,
    );

    await this.courseDurationService.refreshCourseDurationEstimates(targetCourseId, transaction);
    return { courseId: targetCourseId, chapterMap, lessonMap };
  }

  /**
   * Learners' stored progress is recounted for the whole course when chapters were removed, and
   * for every remaining chapter that lost lessons or had lessons moved in or out.
   */
  private async requestProgressRecounts(
    {
      courseId,
      actorId,
      hasRemovedChapters,
      chapterIdsWithRemovedLessons,
      chapterIdsWithMovedLessons,
    }: CourseTransferProgressRecountRequest,
    transaction: DatabasePg,
  ) {
    const changedChapterIds = new Set([
      ...chapterIdsWithRemovedLessons,
      ...chapterIdsWithMovedLessons,
    ]);
    const courseWideRecount = match(hasRemovedChapters)
      .with(true, () => [null])
      .with(false, () => [])
      .exhaustive();
    const recountedChapterIds = [...courseWideRecount, ...changedChapterIds];

    for (const chapterId of recountedChapterIds) {
      await this.outboxPublisher.publish(
        new CourseProgressRecountRequestedEvent({ courseId, chapterId, actorId }),
        transaction,
      );
    }
  }

  /** Creates the mirrored destination course on first transfer and refreshes it on later syncs. */
  private async saveMirroredTargetCourse(
    prepared: CourseTransferPreparedCourse,
    options: CourseTransferMirrorCourseOptions,
    transaction: DatabasePg,
  ): Promise<UUIDType> {
    const { snapshot: sourceSnapshot, resourceCollection } = prepared;
    const sourceTenantId = prepared.source.tenantId;
    const sourceLanguage = sourceSnapshot.course.baseLanguage;
    const courseSettings = normalizeCourseSettings(sourceSnapshot.course.settings);

    const categoryId = await this.syncCategoryFromSource(sourceSnapshot);

    const existingTargetCourse = await this.courseTransferGraphRepository.findCourseByIdInTenant(
      prepared.destination.courseId,
    );

    if (!existingTargetCourse) {
      return this.createTargetCourseFromSource(
        {
          targetCourseId: prepared.destination.courseId,
          entityMapScope: options.entityMapScope,
          sourceTenantId,
          sourceSnapshot,
          sourceLanguage,
          courseSettings,
          categoryId,
          targetAuthorId: options.targetAuthorId,
          resourceCollection,
        },
        transaction,
      );
    }

    await this.updateTargetCourseFromSource({
      targetCourseId: existingTargetCourse.id,
      sourceSnapshot,
      sourceLanguage,
      courseSettings,
      categoryId,
      sourceCourseId: options.linksToSource ? sourceSnapshot.course.id : null,
      sourceTenantId: options.linksToSource ? sourceTenantId : null,
      resourceCollection,
      targetAuthorId: options.targetAuthorId,
    });

    return existingTargetCourse.id;
  }

  private async createTargetCourseFromSource(
    params: CreateTargetCourseFromSourceParams,
    transaction: DatabasePg,
  ): Promise<UUIDType> {
    const courseSettings = applyCopiedCourseSettingsReferences(
      params.courseSettings,
      params.sourceSnapshot.course.id,
      params.resourceCollection,
    );

    const targetCourseId = await this.courseTransferGraphRepository.createTargetCourse({
      id: params.targetCourseId,
      title: toJsonbBuildObject(params.sourceSnapshot.course.title),
      description: toJsonbBuildObject(params.sourceSnapshot.course.description),
      thumbnailS3Key: getCopiedInternalReference(
        params.resourceCollection,
        COURSE_TRANSFER_RESOURCE_GROUPS.COURSES,
        ENTITY_TYPES.COURSE,
        params.sourceSnapshot.course.id,
        "thumbnailS3Key",
        params.sourceSnapshot.course.thumbnailS3Key,
      ),
      thumbnailPositionY: params.sourceSnapshot.course.thumbnailPositionY,
      learningOutcomes: toJsonbBuildObject(params.sourceSnapshot.course.learningOutcomes),
      showAuthorSection: params.sourceSnapshot.course.showAuthorSection,
      status: COURSE_STATUSES.DRAFT,
      hasCertificate: params.sourceSnapshot.course.hasCertificate,
      priceInCents: 0,
      currency: params.sourceSnapshot.course.currency,
      chapterCount: params.sourceSnapshot.course.chapterCount,
      courseType: params.sourceSnapshot.course.courseType,
      authorId: params.targetAuthorId,
      authorMetadata: toNullableJsonbBuildObject(params.sourceSnapshot.course.authorMetadata),
      categoryId: params.categoryId,
      stripeProductId: null,
      stripePriceId: null,
      settings: toJsonbBuildObject(courseSettings),
      baseLanguage: params.sourceSnapshot.course.baseLanguage,
      availableLocales: params.sourceSnapshot.course.availableLocales,
      originType: COURSE_ORIGIN_TYPES.EXPORTED,
      sourceCourseId: params.sourceSnapshot.course.id,
      sourceTenantId: params.sourceTenantId,
    });

    await this.courseTransferGraphRepository.ensureCourseSummaryStats(
      targetCourseId,
      params.targetAuthorId,
    );

    await this.courseVersionService.createInitialVersion(
      targetCourseId,
      params.targetAuthorId,
      transaction,
    );

    await this.courseTransferGraphRepository.upsertMap(
      params.entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.COURSE,
      params.sourceSnapshot.course.id,
      targetCourseId,
      transaction,
    );

    return targetCourseId;
  }

  private async syncCategoryFromSource(sourceSnapshot: SourceSnapshot): Promise<UUIDType> {
    const categoryValues = {
      title: toJsonbBuildObject(sourceSnapshot.category.title),
      baseLanguage: sourceSnapshot.category.baseLanguage,
      availableLocales: sourceSnapshot.category.availableLocales,
    };

    const existingCategory = await this.courseTransferGraphRepository.findCategoryByBaseTitle(
      sourceSnapshot.categoryBaseTitle,
      sourceSnapshot.category.baseLanguage,
    );

    if (existingCategory) {
      await this.courseTransferGraphRepository.updateCategoryFromSource(
        existingCategory.id,
        categoryValues,
      );

      return existingCategory.id;
    }

    const createdCategory =
      await this.courseTransferGraphRepository.createCategoryFromSource(categoryValues);

    if (createdCategory) return createdCategory.id;

    const conflictingCategory =
      await this.courseTransferGraphRepository.findCategoryByLocalizedTitle(
        sourceSnapshot.categoryBaseTitle,
      );

    if (!conflictingCategory) {
      throw new BadRequestException("masterCourse.error.targetCategoryMissing");
    }

    await this.courseTransferGraphRepository.updateCategoryFromSource(
      conflictingCategory.id,
      categoryValues,
    );

    return conflictingCategory.id;
  }

  private async updateTargetCourseFromSource(
    params: UpdateTargetCourseFromSourceParams,
  ): Promise<void> {
    const {
      sourceCourseId,
      sourceTenantId,
      sourceSnapshot: { course },
      courseSettings,
      categoryId,
    } = params;
    const copiedCourseSettings = applyCopiedCourseSettingsReferences(
      courseSettings,
      course.id,
      params.resourceCollection,
    );

    await this.courseTransferGraphRepository.updateTargetCourse(params.targetCourseId, {
      title: toJsonbBuildObject(course.title),
      description: toJsonbBuildObject(course.description),
      thumbnailS3Key: getCopiedInternalReference(
        params.resourceCollection,
        COURSE_TRANSFER_RESOURCE_GROUPS.COURSES,
        ENTITY_TYPES.COURSE,
        course.id,
        "thumbnailS3Key",
        course.thumbnailS3Key,
      ),
      thumbnailPositionY: course.thumbnailPositionY,
      learningOutcomes: toJsonbBuildObject(course.learningOutcomes),
      showAuthorSection: course.showAuthorSection,
      hasCertificate: course.hasCertificate,
      priceInCents: 0,
      currency: course.currency,
      chapterCount: course.chapterCount,
      courseType: course.courseType,
      authorId: params.targetAuthorId,
      authorMetadata: toNullableJsonbBuildObject(course.authorMetadata),
      categoryId,
      stripeProductId: null,
      stripePriceId: null,
      settings: toJsonbBuildObject(copiedCourseSettings),
      baseLanguage: course.baseLanguage,
      availableLocales: course.availableLocales,
      originType: COURSE_ORIGIN_TYPES.EXPORTED,
      sourceCourseId,
      sourceTenantId,
    });
  }
}
