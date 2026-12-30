import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  ALLOWED_LESSON_IMAGE_FILE_TYPES,
  LEARNING_PATH_PROGRESS_STATUSES,
  LEARNING_PATH_STATUSES,
  PERMISSIONS,
  type SupportedLanguages,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from "@repo/shared";

import { setJsonbField } from "src/common/helpers/sqlHelpers";
import { getGroupManagerLearningPathScopeCondition } from "src/common/permissions/group-manager-scope.utils";
import {
  LearningPathCourseSyncEvent,
  CreateLearningPathEvent,
  UpdateLearningPathEvent,
  DeleteLearningPathEvent,
} from "src/events";
import { FileService } from "src/file/file.service";
import { FileGuard } from "src/file/guards/file.guard";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";
import { SEARCH_ENTITY_TYPES } from "src/global-search/global-search.constants";
import { SearchIndexService } from "src/global-search/search-index.service";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { learningPaths as learningPathsTable } from "src/storage/schema";
import { hasDataToUpdate } from "src/utils/hasDataToUpdate";

import { LEARNING_PATH_ERRORS } from "../constants/learning-path.errors";
import { LearningPathCourseRepository } from "../repositories/learning-path-course.repository";
import { LearningPathEnrollmentRepository } from "../repositories/learning-path-enrollment.repository";
import { LearningPathRepository } from "../repositories/learning-path.repository";
import { DEFAULT_LEARNING_PATH_SETTINGS } from "../types/learning-path-settings.types";
import {
  buildLearningPathCourseDetail,
  buildLearningPathProgressSummary,
} from "../utils/learning-path-progress.utils";

import { LearningPathAccessService } from "./learning-path-access.service";
import { LearningPathCourseSyncService } from "./learning-path-course-sync.service";
import { LearningPathExportService } from "./learning-path-export.service";
import { LearningPathProgressService } from "./learning-path-progress.service";

import type {
  CreateLearningPathBody,
  LearningPathCourseOptionSchema,
  LearningPathDetailSchema,
  LearningPathDisplaySchema,
  LearningPathListItemSchema,
  LearningPathSchema,
  UpdateLearningPathBody,
} from "../learning-path.schema";
import type {
  ExistingLearningPath,
  LearningPathCoursePreviewGroup,
  LearningPathUpdateData,
  LearningPathUploadedImages,
} from "../learning-path.types";
import type { Pagination, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { ImageQuality } from "src/file/image-variants/image-variant.types";

@Injectable()
export class LearningPathService {
  private readonly logger = new Logger(LearningPathService.name);

  constructor(
    private readonly learningPathAccessService: LearningPathAccessService,
    private readonly learningPathRepository: LearningPathRepository,
    private readonly learningPathCourseRepository: LearningPathCourseRepository,
    private readonly learningPathEnrollmentRepository: LearningPathEnrollmentRepository,
    private readonly learningPathProgressService: LearningPathProgressService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly fileService: FileService,
    private readonly learningPathCourseSyncService: LearningPathCourseSyncService,
    private readonly learningPathExportService: LearningPathExportService,
    private readonly searchIndexService: SearchIndexService,
    private readonly localizationService: LocalizationService,
  ) {}

  private async ensureLocalizedLearningPathExists(
    learningPathId: UUIDType,
    language?: SupportedLanguages,
  ): Promise<LearningPathSchema> {
    const learningPath = await this.learningPathRepository.findLocalizedLearningPathById(
      learningPathId,
      language,
    );

    if (!learningPath) {
      throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
    }

    return learningPath;
  }

  private async buildLearningPathActivitySnapshot(
    learningPathId: UUIDType,
    language?: SupportedLanguages,
  ) {
    const {
      language: resolvedLanguage,
      baseLanguage,
      availableLocales,
    } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LEARNING_PATH,
      learningPathId,
      language,
    );

    const snapshot = await this.learningPathRepository.getLearningPathActivitySnapshot(
      learningPathId,
      resolvedLanguage,
    );

    if (!snapshot) {
      throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
    }

    return {
      ...snapshot,
      baseLanguage,
      availableLocales: Array.isArray(availableLocales) ? availableLocales : [availableLocales],
    };
  }

  private buildUpdateData(
    existingLearningPath: ExistingLearningPath,
    updateLearningPathData: Partial<
      Omit<UpdateLearningPathBody, "language" | "certificateSignature">
    > & {
      certificateSignature?: string | null;
    },
    language?: SupportedLanguages,
  ): LearningPathUpdateData {
    const directFields: Array<
      keyof Omit<UpdateLearningPathBody, "language" | "title" | "description">
    > = ["thumbnailReference", "status", "includesCertificate", "sequenceEnabled"];

    const updateData: LearningPathUpdateData = {};

    if (language) {
      const titleUpdate = setJsonbField(
        learningPathsTable.title,
        language,
        updateLearningPathData.title,
      );
      const descriptionUpdate = setJsonbField(
        learningPathsTable.description,
        language,
        updateLearningPathData.description,
      );

      if (titleUpdate) updateData.title = titleUpdate;
      if (descriptionUpdate) updateData.description = descriptionUpdate;
    }

    directFields.forEach((field) => {
      if (field in updateLearningPathData && updateLearningPathData[field] !== undefined) {
        Object.assign(updateData, { [field]: updateLearningPathData[field] });
      }
    });

    const settingsUpdates = updateLearningPathData.settings ?? {};
    const hasSettingsUpdate =
      updateLearningPathData.certificateSignature !== undefined ||
      settingsUpdates.certificateFontColor !== undefined ||
      settingsUpdates.removeCertificateSignature !== undefined;

    if (hasSettingsUpdate) {
      const currentSettings = existingLearningPath.settings ?? DEFAULT_LEARNING_PATH_SETTINGS;
      updateData.settings = {
        ...DEFAULT_LEARNING_PATH_SETTINGS,
        ...currentSettings,
        ...(settingsUpdates.certificateFontColor !== undefined
          ? { certificateFontColor: settingsUpdates.certificateFontColor }
          : {}),
        ...(updateLearningPathData.certificateSignature !== undefined
          ? { certificateSignature: updateLearningPathData.certificateSignature }
          : {}),
        ...(settingsUpdates.removeCertificateSignature ? { certificateSignature: null } : {}),
      };
    }

    return updateData;
  }

  private async validateUploadFile(
    file: Express.Multer.File | null | undefined,
    allowedTypes: readonly string[],
  ) {
    if (!file) return;

    await FileGuard.validateFile(file, { allowedTypes, maxSize: MAX_IMAGE_FILE_SIZE_BYTES });
  }

  private async uploadLearningPathImages(
    tenantId: UUIDType,
    thumbnail?: Express.Multer.File | null,
    certificateSignature?: Express.Multer.File | null,
  ): Promise<LearningPathUploadedImages> {
    await this.validateUploadFile(thumbnail, ALLOWED_LESSON_IMAGE_FILE_TYPES);
    await this.validateUploadFile(certificateSignature, ALLOWED_LESSON_IMAGE_FILE_TYPES);

    const uploadedImages: LearningPathUploadedImages = {};

    if (thumbnail) {
      const { fileKey } = await this.fileService.uploadFile(thumbnail, "learning-path", tenantId);
      uploadedImages.thumbnailReference = fileKey;
    }

    if (certificateSignature) {
      const { fileKey } = await this.fileService.uploadFile(
        certificateSignature,
        "learning-path-certificate",
        tenantId,
      );
      uploadedImages.certificateSignature = fileKey;
    }

    return uploadedImages;
  }

  async createLearningPath(
    body: CreateLearningPathBody,
    currentUser: CurrentUserType,
    thumbnail?: Express.Multer.File | null,
    certificateSignature?: Express.Multer.File | null,
  ) {
    this.learningPathAccessService.assertPermission(currentUser, PERMISSIONS.LEARNING_PATH_CREATE);

    const {
      thumbnail: _thumbnailField,
      certificateSignature: _signatureField,
      ...rawCreateData
    } = body;
    const createData = {
      ...rawCreateData,
      ...(await this.uploadLearningPathImages(
        currentUser.tenantId,
        thumbnail,
        certificateSignature,
      )),
    };

    const createdLearningPath = await this.learningPathRepository.createLearningPath(
      createData,
      currentUser,
    );

    if (!createdLearningPath) {
      throw new UnprocessableEntityException(LEARNING_PATH_ERRORS.CREATE_FAILED);
    }

    const createdSnapshot = await this.buildLearningPathActivitySnapshot(
      createdLearningPath.id,
      body.language,
    );

    await this.outboxPublisher.publish(
      new CreateLearningPathEvent({
        learningPathId: createdLearningPath.id,
        actor: currentUser,
        createdLearningPath: createdSnapshot,
      }),
    );

    await this.searchIndexService.refreshLearningPath(createdLearningPath.id);

    return this.ensureLocalizedLearningPathExists(createdLearningPath.id, body.language);
  }

  async getLearningPaths(
    currentUser: CurrentUserType,
    page?: number,
    perPage?: number,
    language?: SupportedLanguages,
    searchQuery?: string,
  ): Promise<{ data: LearningPathListItemSchema[]; pagination: Pagination }> {
    this.learningPathAccessService.assertReadPermission(currentUser);

    const canReadAll = this.learningPathAccessService.canReadAllLearningPaths(currentUser);
    const canReadOwn = this.learningPathAccessService.canReadOwnLearningPaths(currentUser);
    const studentScopedUserId = canReadAll ? undefined : currentUser.userId;
    const managerScope = getGroupManagerLearningPathScopeCondition(
      currentUser,
      learningPathsTable.id,
      [PERMISSIONS.LEARNING_PATH_READ],
    );

    const learningPaths = await this.learningPathRepository.getLearningPaths({
      page,
      perPage,
      language,
      searchQuery,
      visibility: {
        canReadAll: canReadAll || !!managerScope,
        canReadOwn,
        studentId: currentUser.userId,
      },
      scopeCondition: managerScope,
    });

    const learningPathIds = learningPaths.data.map((learningPath) => learningPath.id);

    const enrolledLearningPathIds = new Set(
      await this.learningPathEnrollmentRepository.getEnrolledLearningPathIds(
        learningPathIds,
        studentScopedUserId,
      ),
    );
    const editableCourseLearningPathIds = learningPaths.data
      .filter((learningPath) =>
        this.learningPathAccessService.canUpdateLearningPathCourses(currentUser, learningPath),
      )
      .map((learningPath) => learningPath.id);
    const availableCourseOptionsByPathId =
      editableCourseLearningPathIds.length > 0
        ? await this.buildLearningPathAvailableCourseOptions(
            editableCourseLearningPathIds,
            language,
          )
        : new Map();

    const coursePreviews = await this.learningPathCourseRepository.getLearningPathCoursePreviews(
      learningPathIds,
      studentScopedUserId,
      language,
    );

    const coursePreviewsByPathId =
      await this.buildLearningPathCoursePreviewsByPathId(coursePreviews);

    return {
      ...learningPaths,
      data: await Promise.all(
        learningPaths.data.map(async (learningPath) => ({
          ...(await this.buildLearningPathDisplay(
            learningPath,
            enrolledLearningPathIds.has(learningPath.id),
          )),
          courses: coursePreviewsByPathId.get(learningPath.id) ?? [],
          availableCourseOptions: availableCourseOptionsByPathId.get(learningPath.id) ?? [],
        })),
      ),
    };
  }

  async getLearningPathById(
    learningPathId: UUIDType,
    currentUser: CurrentUserType,
    language?: SupportedLanguages,
  ): Promise<LearningPathDetailSchema> {
    this.learningPathAccessService.assertReadPermission(currentUser);

    const learningPath =
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId);

    await this.learningPathAccessService.assertLearningPathInManagerScope(
      learningPathId,
      currentUser,
      [PERMISSIONS.LEARNING_PATH_READ],
    );

    const progressState = await this.learningPathProgressService.getLearningPathProgressState(
      learningPathId,
      currentUser.userId,
    );

    if (
      !this.learningPathAccessService.canReadAllLearningPaths(currentUser) &&
      !(
        this.learningPathAccessService.canReadOwnLearningPaths(currentUser) &&
        learningPath.authorId === currentUser.userId
      ) &&
      learningPath.status !== LEARNING_PATH_STATUSES.PUBLISHED &&
      !progressState.isEnrolled
    ) {
      throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
    }

    const progressSummary = buildLearningPathProgressSummary(progressState);
    const canUpdateCourses = this.learningPathAccessService.canUpdateLearningPathCourses(
      currentUser,
      learningPath,
    );
    const availableCourseOptionsByPathId = canUpdateCourses
      ? await this.buildLearningPathAvailableCourseOptions([learningPathId], language)
      : new Map();

    const localizedLearningPath = await this.learningPathRepository.findLocalizedLearningPathById(
      learningPathId,
      language,
    );

    if (!localizedLearningPath) throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);

    return {
      ...(await this.buildLearningPathDisplay(localizedLearningPath, progressState.isEnrolled)),
      ...progressSummary,
      availableCourseOptions: availableCourseOptionsByPathId.get(learningPathId) ?? [],
      certificateReady:
        learningPath.includesCertificate &&
        progressSummary.progress === LEARNING_PATH_PROGRESS_STATUSES.COMPLETED,
      courses: buildLearningPathCourseDetail(
        progressState.courses,
        progressState.studentCourseProgressRows,
        progressState.isEnrolled,
        learningPath.sequenceEnabled,
      ),
    };
  }

  async updateLearningPath(
    learningPathId: UUIDType,
    body: UpdateLearningPathBody,
    currentUser: CurrentUserType,
    thumbnail?: Express.Multer.File | null,
    certificateSignature?: Express.Multer.File | null,
  ) {
    const existingLearningPath =
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId);
    this.learningPathAccessService.assertUpdatePermission(currentUser, existingLearningPath);

    const {
      language,
      thumbnail: _thumbnailField,
      certificateSignature: _signatureField,
      ...rawUpdateLearningPathData
    } = body;
    const updateLearningPathData = {
      ...rawUpdateLearningPathData,
      ...(await this.uploadLearningPathImages(
        currentUser.tenantId,
        thumbnail,
        certificateSignature,
      )),
    };

    const hasLocalizedUpdates =
      updateLearningPathData.title !== undefined ||
      updateLearningPathData.description !== undefined;

    if (hasLocalizedUpdates && !language) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.UPDATE_MISSING_LANGUAGE);
    }

    if (
      hasLocalizedUpdates &&
      language &&
      !existingLearningPath.availableLocales.includes(language)
    ) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.LANGUAGE_NOT_SUPPORTED);
    }

    const updateData = this.buildUpdateData(existingLearningPath, updateLearningPathData, language);

    if (!hasDataToUpdate(updateData) && updateData.thumbnailReference !== null) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.UPDATE_FAILED);
    }

    const sequenceEnabledChanged =
      updateData.sequenceEnabled !== undefined &&
      updateData.sequenceEnabled !== existingLearningPath.sequenceEnabled;
    const includesCertificateChanged =
      updateData.includesCertificate !== undefined &&
      updateData.includesCertificate !== existingLearningPath.includesCertificate;

    const previousSnapshot = await this.buildLearningPathActivitySnapshot(learningPathId, language);

    const updatedLearningPath = await this.learningPathRepository.runInTransaction(async (trx) => {
      const learningPath = await this.learningPathRepository.updateLearningPath(
        learningPathId,
        updateData,
        trx,
      );

      await this.learningPathExportService.queueSyncForSourceLearningPath(
        learningPathId,
        "update-learning-path",
      );

      if (learningPath && (sequenceEnabledChanged || includesCertificateChanged)) {
        await this.outboxPublisher.publish(
          new LearningPathCourseSyncEvent({ tenantId: currentUser.tenantId, learningPathId }),
          trx,
        );
      }

      return learningPath;
    });

    if (!updatedLearningPath) {
      throw new UnprocessableEntityException(LEARNING_PATH_ERRORS.UPDATE_FAILED);
    }

    const updatedSnapshot = await this.buildLearningPathActivitySnapshot(learningPathId, language);

    await this.outboxPublisher.publish(
      new UpdateLearningPathEvent({
        learningPathId,
        actor: currentUser,
        previousLearningPathData: previousSnapshot,
        updatedLearningPathData: updatedSnapshot,
      }),
    );

    await this.searchIndexService.refreshLearningPath(learningPathId);

    return this.ensureLocalizedLearningPathExists(
      updatedLearningPath.id,
      language ?? updatedLearningPath.baseLanguage,
    );
  }

  async createLanguage(
    learningPathId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    const learningPath =
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId);
    this.learningPathAccessService.assertUpdatePermission(currentUser, learningPath);

    if (learningPath.availableLocales.includes(language)) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.LANGUAGE_ALREADY_EXISTS);
    }

    const updatedLearningPath = await this.learningPathRepository.runInTransaction(
      async (transaction) => {
        const updatedPath = await this.learningPathRepository.updateLearningPath(
          learningPathId,
          { availableLocales: [...learningPath.availableLocales, language] },
          transaction,
        );
        await this.learningPathExportService.queueSyncForSourceLearningPath(
          learningPathId,
          "add-learning-path-language",
        );
        return updatedPath;
      },
    );

    if (!updatedLearningPath) {
      throw new UnprocessableEntityException(LEARNING_PATH_ERRORS.UPDATE_FAILED);
    }

    await this.searchIndexService.refreshLearningPath(learningPathId);

    return this.ensureLocalizedLearningPathExists(updatedLearningPath.id, language);
  }

  async deleteLearningPath(learningPathId: UUIDType, currentUser: CurrentUserType) {
    this.learningPathAccessService.assertPermission(currentUser, PERMISSIONS.LEARNING_PATH_DELETE);

    const [deletedLearningPath] = await this.learningPathRepository.runInTransaction(
      async (trx) => {
        await this.learningPathAccessService.ensureLearningPathExists(learningPathId, trx);

        const studentIds = await this.learningPathEnrollmentRepository.getLearningPathStudentIds(
          learningPathId,
          trx,
        );

        await this.learningPathCourseSyncService.removeLearningPathCourseAccess(
          learningPathId,
          studentIds,
          trx,
        );

        return this.learningPathRepository.deleteLearningPath(learningPathId, trx);
      },
    );

    if (!deletedLearningPath) {
      throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
    }

    await this.outboxPublisher.publish(
      new DeleteLearningPathEvent({
        learningPathId,
        actor: currentUser,
      }),
    );

    await this.searchIndexService.deleteEntityDocuments({
      entityType: SEARCH_ENTITY_TYPES.LEARNING_PATH,
      entityId: learningPathId,
    });
  }

  private async buildLearningPathDisplay(
    learningPath: LearningPathSchema,
    isEnrolled = false,
  ): Promise<LearningPathDisplaySchema> {
    return {
      ...learningPath,
      thumbnailReference: await this.resolveFileUrl(
        learningPath.thumbnailReference,
        IMAGE_QUALITY.SM,
      ),
      settings: {
        certificateSignatureUrl: await this.resolveFileUrl(
          learningPath.settings?.certificateSignature,
          IMAGE_QUALITY.SM,
        ),
        certificateFontColor: learningPath.settings?.certificateFontColor ?? null,
      },
      isEnrolled,
      title: learningPath.title,
      description: learningPath.description,
    };
  }

  private async buildLearningPathAvailableCourseOptions(
    learningPathIds: UUIDType[],
    language?: SupportedLanguages,
  ): Promise<Map<string, LearningPathCourseOptionSchema[]>> {
    if (learningPathIds.length === 0) return new Map();

    const [linkedCourseRows, courseOptions] = await Promise.all([
      this.learningPathCourseRepository.getLearningPathCourseIdsForPaths(learningPathIds),
      this.learningPathCourseRepository.getLearningPathCourseOptions(language),
    ]);

    const linkedCourseIdsByPath = new Map<string, Set<string>>();
    for (const row of linkedCourseRows) {
      const currentSet = linkedCourseIdsByPath.get(row.learningPathId);
      if (currentSet) {
        currentSet.add(row.courseId);
      } else {
        linkedCourseIdsByPath.set(row.learningPathId, new Set([row.courseId]));
      }
    }

    const resolvedCourseOptions = await Promise.all(
      courseOptions.map(async (courseOption) => ({
        ...courseOption,
        imageUrl: await this.resolveFileUrl(courseOption.imageUrl, IMAGE_QUALITY.SM),
      })),
    );

    const result = new Map<string, LearningPathCourseOptionSchema[]>();

    for (const learningPathId of learningPathIds) {
      const linkedCourseIds = linkedCourseIdsByPath.get(learningPathId) ?? new Set();
      result.set(
        learningPathId,
        resolvedCourseOptions.filter((option) => !linkedCourseIds.has(option.value)),
      );
    }

    return result;
  }

  private async buildLearningPathCoursePreviewsByPathId(groups: LearningPathCoursePreviewGroup[]) {
    const result = new Map<string, LearningPathCoursePreviewGroup["courses"]>();

    for (const group of groups) {
      result.set(
        group.learningPathId,
        await Promise.all(
          group.courses.map(async (course) => ({
            ...course,
            thumbnailUrl: await this.resolveFileUrl(course.thumbnailUrl, IMAGE_QUALITY.SM),
          })),
        ),
      );
    }

    return result;
  }

  private async resolveFileUrl(reference: string | null, quality: ImageQuality = IMAGE_QUALITY.XL) {
    if (!reference) return null;

    try {
      return await this.fileService.getFileUrl(reference, { quality });
    } catch (error) {
      this.logger.error(`Failed to get signed URL for ${reference}:`, error);
      return reference;
    }
  }
}
