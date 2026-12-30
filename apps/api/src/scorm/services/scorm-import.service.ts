import { randomUUID } from "node:crypto";

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import {
  PERMISSIONS,
  SCORM_IMPORT_ACTION,
  SCORM_PACKAGE_ENTITY_TYPE,
  SCORM_PACKAGE_STATUS,
  SCORM_STANDARD,
} from "@repo/shared";
import { match } from "ts-pattern";

import { DatabasePg } from "src/common";
import { hasAnyPermission } from "src/common/permissions/permission.utils";
import { CourseVersionService } from "src/course-versions/course-version.service";
import { CourseService } from "src/courses/course.service";
import { CreateScormEvent } from "src/events/scorm/create-scorm.event";
import { FileService } from "src/file/file.service";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { AdminLessonService } from "src/lesson/services/adminLesson.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { S3Service } from "src/s3/s3.service";
import { DB } from "src/storage/db/db.providers";

import { ScormRepository } from "../repositories/scorm.repository";
import { ScormQueueService } from "../scorm-queue.service";
import { getScormStagedUploadReference } from "../scorm-storage-paths";

import {
  buildBufferedImportJobData,
  buildImportResult,
  buildImportStatusSubject,
  buildStreamedImportJobData,
  getImportTarget,
  isStreamedImportJob,
} from "./scorm-import-job.utils";
import { ScormImportNotifierService } from "./scorm-import-notifier.service";
import { ScormPackageStorageService } from "./scorm-package-storage.service";

import type { InitScormImportBody } from "../schemas/scormImport.schema";
import type {
  AnyScormImportJobData,
  AttachScormLessonPackageParams,
  CompleteTusImportParams,
  CompleteTusImportResult,
  CreateScormCourseImportParams,
  CreateScormLessonImportParams,
  InitTusImportParams,
  InitTusImportResult,
  QueuedScormPackageFile,
  ScormImportJobData,
  ScormImportResult,
  ScormImportTarget,
  PersistedScormImport,
  ScormCourseImportTarget,
  ScormLessonImportTarget,
  ScormLessonPackageAttachTarget,
  ScormPackageArtifacts,
  ScormPackageRecord,
} from "../scorm.types";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class ScormImportService {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly scormRepository: ScormRepository,
    private readonly scormPackageStorageService: ScormPackageStorageService,
    private readonly scormImportNotifierService: ScormImportNotifierService,
    private readonly scormQueueService: ScormQueueService,
    private readonly courseService: CourseService,
    private readonly courseVersionService: CourseVersionService,
    private readonly adminLessonService: AdminLessonService,
    private readonly fileService: FileService,
    private readonly s3Service: S3Service,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async resolveThumbnailS3Key(
    existingThumbnailS3Key: string | undefined,
    thumbnail: Express.Multer.File | undefined,
    currentUser: CurrentUserType,
  ) {
    if (existingThumbnailS3Key) return existingThumbnailS3Key;
    if (!thumbnail) return undefined;

    const uploadedFile = await this.fileService.uploadFile(
      thumbnail,
      "course",
      currentUser.tenantId,
    );
    return uploadedFile.fileKey;
  }

  async initTusImport({
    importRequest,
    currentUser,
  }: InitTusImportParams): Promise<InitTusImportResult> {
    if (!hasAnyPermission(currentUser.permissions, this.getRequiredPermissions(importRequest))) {
      throw new ForbiddenException("auth.error.missingPermission");
    }

    const packageId = randomUUID();
    const stagedFileReference = getScormStagedUploadReference(
      currentUser.tenantId,
      packageId,
      importRequest.filename,
    );
    const { uploadId: multipartUploadId } = await this.s3Service.createMultipartUpload(
      stagedFileReference,
      importRequest.mimeType || "application/zip",
    );

    return { packageId, uploadId: packageId, stagedFileReference, multipartUploadId };
  }

  async completeTusImport({
    session,
    currentUser,
  }: CompleteTusImportParams): Promise<CompleteTusImportResult> {
    const jobData = buildStreamedImportJobData(session, currentUser);
    const target = getImportTarget(jobData);

    await this.assertImportTargetAvailable(target);

    const artifacts = await this.scormPackageStorageService.prepareStreamedPackage(
      jobData.scormPackage,
      currentUser.tenantId,
      jobData.packageId,
    );
    const result = await this.persistImport(target, artifacts, jobData.scormPackage, currentUser);

    try {
      await this.enqueueImportJob({ ...jobData, result });
    } catch (error) {
      await this.rollbackImport(target, result, currentUser);
      throw error;
    }

    return result;
  }

  createCourseImport({
    scormPackage,
    metadata,
    currentUser,
    isPlaywrightTest,
  }: CreateScormCourseImportParams) {
    return this.importBufferedPackage(
      { action: SCORM_IMPORT_ACTION.CREATE_COURSE, metadata, isPlaywrightTest },
      scormPackage,
      currentUser,
    );
  }

  createLessonImport({ scormPackage, metadata, currentUser }: CreateScormLessonImportParams) {
    return this.importBufferedPackage(
      { action: SCORM_IMPORT_ACTION.CREATE_LESSON, metadata },
      scormPackage,
      currentUser,
    );
  }

  attachLessonPackage({
    lessonId,
    scormPackage,
    metadata,
    currentUser,
  }: AttachScormLessonPackageParams) {
    return this.importBufferedPackage(
      { action: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE, lessonId, metadata },
      scormPackage,
      currentUser,
    );
  }

  async extractQueuedPackage(jobData: AnyScormImportJobData): Promise<ScormImportResult> {
    const target = getImportTarget(jobData);
    const { tenantId } = jobData.currentUser;
    const uploadedReferences: string[] = [];
    let createdResult: ScormImportResult | undefined;

    try {
      let result = jobData.result;

      if (!result) {
        result = await this.persistQueuedImport(jobData);
        createdResult = result;
      }

      if (isStreamedImportJob(jobData)) {
        await this.scormPackageStorageService.uploadStreamedPackageFiles(
          jobData.scormPackage,
          tenantId,
          result.packageId,
          uploadedReferences,
        );
      } else {
        const scormPackage = await this.scormPackageStorageService.loadStagedPackage(
          jobData.scormPackage,
        );
        const artifacts = this.scormPackageStorageService.prepareBufferedPackage(
          scormPackage,
          tenantId,
          jobData.packageId,
        );
        await this.scormPackageStorageService.uploadBufferedPackageFiles(
          artifacts,
          tenantId,
          uploadedReferences,
        );
      }

      await this.scormRepository.markPackageReady(jobData.packageId);
      await this.publishPackageCreatedEvent(jobData, target);

      this.scormImportNotifierService.publishStatus(
        buildImportStatusSubject(jobData, result),
        SCORM_PACKAGE_STATUS.READY,
      );

      return result;
    } catch (error) {
      await this.scormPackageStorageService.deleteFiles(uploadedReferences);

      if (createdResult) await this.rollbackImport(target, createdResult, jobData.currentUser);

      throw error;
    } finally {
      await this.scormPackageStorageService.deleteFiles([jobData.scormPackage.stagedFileReference]);
    }
  }

  async rollBackFailedImport(jobData: AnyScormImportJobData) {
    try {
      if (jobData.result) {
        await this.rollbackImport(getImportTarget(jobData), jobData.result, jobData.currentUser);
      }
    } finally {
      this.scormImportNotifierService.publishStatus(
        buildImportStatusSubject(jobData),
        SCORM_PACKAGE_STATUS.FAILED,
      );
    }
  }

  private async importBufferedPackage(
    target: ScormImportTarget,
    scormPackage: Express.Multer.File,
    currentUser: CurrentUserType,
  ): Promise<ScormImportResult> {
    const { packageId, queuedPackage } = await this.scormPackageStorageService.stagePackage(
      scormPackage,
      currentUser.tenantId,
    );

    let result: ScormImportResult | undefined;
    let jobData: ScormImportJobData | undefined;

    try {
      await this.assertImportTargetAvailable(target);

      const artifacts = this.scormPackageStorageService.prepareBufferedPackage(
        scormPackage,
        currentUser.tenantId,
        packageId,
      );

      result = await this.persistImport(target, artifacts, queuedPackage, currentUser);
      jobData = buildBufferedImportJobData({
        target,
        packageId,
        scormPackage: queuedPackage,
        result,
        currentUser,
      });

      await this.enqueueImportJob(jobData);

      return result;
    } catch (error) {
      await this.scormPackageStorageService.deleteFiles([queuedPackage.stagedFileReference]);

      if (result) await this.rollbackImport(target, result, currentUser);

      if (jobData) {
        this.scormImportNotifierService.publishStatus(
          buildImportStatusSubject(jobData),
          SCORM_PACKAGE_STATUS.FAILED,
        );
      }

      throw error;
    }
  }

  /** Supports streamed jobs queued before the request started persisting the import itself. */
  private async persistQueuedImport(jobData: AnyScormImportJobData) {
    if (!isStreamedImportJob(jobData)) {
      throw new InternalServerErrorException("adminScorm.errors.unsupportedImportAction");
    }

    const target = getImportTarget(jobData);

    await this.assertImportTargetAvailable(target);

    const artifacts = await this.scormPackageStorageService.prepareStreamedPackage(
      jobData.scormPackage,
      jobData.currentUser.tenantId,
      jobData.packageId,
    );

    return this.persistImport(target, artifacts, jobData.scormPackage, jobData.currentUser);
  }

  /** Persists the course structure and package; rolls back if announcing the change fails. */
  private async persistImport(
    target: ScormImportTarget,
    artifacts: ScormPackageArtifacts,
    scormPackage: QueuedScormPackageFile,
    currentUser: CurrentUserType,
  ): Promise<ScormImportResult> {
    const { id, packageId, publishCreatedEvent } = await this.persistImportTarget(
      target,
      artifacts,
      currentUser,
    );
    const result = buildImportResult({
      id,
      packageId,
      scormPackage,
      scoCount: artifacts.manifest.scos.length,
    });

    try {
      await publishCreatedEvent();
    } catch (error) {
      await this.rollbackImport(target, result, currentUser);
      throw error;
    }

    return result;
  }

  private async persistImportTarget(
    target: ScormImportTarget,
    artifacts: ScormPackageArtifacts,
    currentUser: CurrentUserType,
  ) {
    const packageRecord: ScormPackageRecord = {
      packageId: artifacts.packageId,
      manifest: artifacts.manifest,
      originalFileReference: artifacts.originalFileReference,
      extractedFilesReference: artifacts.extractedFilesReference,
      manifestEntryPoint: artifacts.manifest.scos[0].launchPath,
      manifestReference: artifacts.manifestReference,
      currentUser,
    };

    return match(target)
      .with({ action: SCORM_IMPORT_ACTION.CREATE_COURSE }, (courseTarget) =>
        this.persistCourseImport(courseTarget, packageRecord),
      )
      .with({ action: SCORM_IMPORT_ACTION.CREATE_LESSON }, (lessonTarget) =>
        this.persistLessonImport(lessonTarget, packageRecord),
      )
      .with({ action: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE }, (attachTarget) =>
        this.persistAttachedLessonPackage(attachTarget, packageRecord),
      )
      .exhaustive();
  }

  private async persistCourseImport(
    target: ScormCourseImportTarget,
    packageRecord: ScormPackageRecord,
  ): Promise<PersistedScormImport> {
    const { currentUser } = packageRecord;
    const { course, packageIds } = await this.db.transaction(async (trx) => {
      const createdCourse = await this.courseService.createCourseInTransaction(
        { ...target.metadata, status: target.metadata.status ?? "draft", isScorm: true },
        currentUser,
        target.isPlaywrightTest,
        trx,
      );
      const courseVersionId = await this.courseVersionService.getAuthoringVersionId(
        createdCourse.id,
        trx,
      );
      const persistedPackageIds = await this.scormRepository.persistCoursePackage(
        {
          ...packageRecord,
          courseId: createdCourse.id,
          courseVersionId,
          metadata: target.metadata,
        },
        trx,
      );

      return { course: createdCourse, packageIds: persistedPackageIds };
    });

    return {
      id: course.id,
      packageId: packageIds[0] ?? packageRecord.packageId,
      publishCreatedEvent: () =>
        this.courseService.publishCreateCourseEvent(
          course.id,
          target.metadata.language,
          currentUser,
        ),
    };
  }

  private async persistLessonImport(
    target: ScormLessonImportTarget,
    packageRecord: ScormPackageRecord,
  ): Promise<PersistedScormImport> {
    const { currentUser } = packageRecord;
    const lesson = await this.db.transaction(async (trx) => {
      const createdLesson = await this.adminLessonService.createLessonForChapterInTransaction(
        {
          chapterId: target.metadata.chapterId,
          writeGuard: target.metadata.writeGuard,
          title: target.metadata.title,
          description: "",
          type: LESSON_TYPES.SCORM,
        },
        currentUser,
        trx,
      );

      await this.scormRepository.persistLessonPackage(
        { ...packageRecord, lessonId: createdLesson.lessonId, language: target.metadata.language },
        trx,
      );

      return createdLesson;
    });

    return {
      id: lesson.lessonId,
      packageId: packageRecord.packageId,
      publishCreatedEvent: () =>
        this.adminLessonService.publishCreateLessonEvent(
          lesson.lessonId,
          lesson.language,
          currentUser,
        ),
    };
  }

  private async persistAttachedLessonPackage(
    target: ScormLessonPackageAttachTarget,
    packageRecord: ScormPackageRecord,
  ): Promise<PersistedScormImport> {
    await this.adminLessonService.updateLesson(
      target.lessonId,
      {
        title: target.metadata.title,
        writeGuard: target.metadata.writeGuard,
        description: "",
        type: LESSON_TYPES.SCORM,
        language: target.metadata.language,
      },
      packageRecord.currentUser,
    );

    await this.db.transaction((trx) =>
      this.scormRepository.persistLessonPackage(
        { ...packageRecord, lessonId: target.lessonId, language: target.metadata.language },
        trx,
      ),
    );

    return {
      id: target.lessonId,
      packageId: packageRecord.packageId,
      publishCreatedEvent: async () => undefined,
    };
  }

  private async rollbackImport(
    target: ScormImportTarget,
    result: ScormImportResult,
    currentUser: CurrentUserType,
  ) {
    await match(target.action)
      .with(SCORM_IMPORT_ACTION.CREATE_COURSE, () =>
        this.scormRepository.deleteImportedCourse(result.id),
      )
      .with(SCORM_IMPORT_ACTION.CREATE_LESSON, () =>
        this.removeImportedLesson(result.id, currentUser),
      )
      .with(SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE, () =>
        this.scormRepository.deletePackage(result.packageId),
      )
      .exhaustive();
  }

  private async removeImportedLesson(lessonId: UUIDType, currentUser: CurrentUserType) {
    try {
      await this.adminLessonService.removeLesson(lessonId, currentUser);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
    }

    await this.scormRepository.deleteLessonPackages(lessonId);
  }

  private async assertImportTargetAvailable(target: ScormImportTarget) {
    if (target.action !== SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE) return;

    const existingPackage = await this.scormRepository.findLessonPackage({
      lessonId: target.lessonId,
      language: target.metadata.language,
    });

    if (existingPackage) throw new BadRequestException("adminScorm.errors.packageAlreadyAttached");
  }

  private async enqueueImportJob(jobData: AnyScormImportJobData) {
    this.scormImportNotifierService.publishStatus(
      buildImportStatusSubject(jobData),
      SCORM_PACKAGE_STATUS.PROCESSING,
    );

    await this.scormQueueService.enqueueImportJob(jobData);
  }

  private async publishPackageCreatedEvent(
    jobData: AnyScormImportJobData,
    target: ScormImportTarget,
  ) {
    await this.outboxPublisher.publish(
      new CreateScormEvent({
        scormId: jobData.packageId,
        actor: jobData.currentUser,
        createdScorm: {
          id: jobData.packageId,
          entityType: match(target.action)
            .with(SCORM_IMPORT_ACTION.CREATE_COURSE, () => SCORM_PACKAGE_ENTITY_TYPE.COURSE)
            .with(
              SCORM_IMPORT_ACTION.CREATE_LESSON,
              SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
              () => SCORM_PACKAGE_ENTITY_TYPE.LESSON,
            )
            .exhaustive(),
          standard: SCORM_STANDARD.SCORM_1_2,
          status: SCORM_PACKAGE_STATUS.READY,
        },
      }),
      this.db,
    );
  }

  private getRequiredPermissions(importRequest: InitScormImportBody) {
    return match(importRequest.action)
      .with(SCORM_IMPORT_ACTION.CREATE_COURSE, () => [PERMISSIONS.COURSE_CREATE])
      .with(SCORM_IMPORT_ACTION.CREATE_LESSON, SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE, () => [
        PERMISSIONS.COURSE_UPDATE,
        PERMISSIONS.COURSE_UPDATE_OWN,
      ])
      .exhaustive();
  }
}
