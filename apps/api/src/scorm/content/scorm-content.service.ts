import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { PERMISSIONS, SCORM_PACKAGE_STATUS } from "@repo/shared";

import { canUpdateCourseByAuthor } from "src/common/permissions/course-permission.utils";
import { S3Service } from "src/s3/s3.service";

import { ScormRepository } from "../repositories/scorm.repository";
import { resolveScormContentTypeFromFilename } from "../scorm-content-type";
import { getScormContentObjectReference } from "../scorm-storage-paths";

import type { ScormContentAccessScope, ScormContentGrant } from "./scorm-content.types";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

const CONTENT_NOT_FOUND = "adminScorm.errors.runtime.contentNotFound";
const CONTENT_FORBIDDEN = "adminScorm.errors.runtime.contentForbidden";

@Injectable()
export class ScormContentService {
  constructor(
    private readonly scormRepository: ScormRepository,
    private readonly s3Service: S3Service,
  ) {}

  async assertContentGrantAccess(grant: ScormContentGrant) {
    const scormPackage = await this.findReadyPackage(grant.packageId);

    if (scormPackage.extractedFilesReference !== grant.extractedFilesReference) {
      throw new NotFoundException(CONTENT_NOT_FOUND);
    }

    await this.assertContentAccess(grant);
  }

  async getContentGrantDetails(scope: ScormContentAccessScope) {
    await this.assertContentAccess(scope);
    const { extractedFilesReference } = await this.findReadyPackage(scope.packageId);

    return { extractedFilesReference };
  }

  async getContentFile(params: ScormContentAccessScope & { relativePath: string; range?: string }) {
    const scormPackage = await this.findReadyPackage(params.packageId);

    await this.assertContentAccess(params);

    const objectReference = getScormContentObjectReference(
      scormPackage.extractedFilesReference,
      params.relativePath,
    );

    try {
      const file = await this.s3Service.getFileStream(objectReference, params.range);

      return {
        ...file,
        contentType: resolveScormContentTypeFromFilename(params.relativePath, file.contentType),
      };
    } catch (error) {
      if (isMissingObjectError(error)) throw new NotFoundException(CONTENT_NOT_FOUND);

      throw new InternalServerErrorException(CONTENT_NOT_FOUND);
    }
  }

  /**
   * Preview is open to course editors (`COURSE_UPDATE_OWN` only for their own courses), Learn-mode
   * users, and signed-in users eligible for the public free-course preview.
   */
  async assertLessonPreviewAccess(
    packageId: UUIDType,
    lessonId: UUIDType,
    currentUser: CurrentUserType,
  ) {
    const previewLesson = await this.scormRepository.findPackageLessonCourseAuthor(
      packageId,
      lessonId,
    );

    if (!previewLesson) throw new NotFoundException(CONTENT_NOT_FOUND);

    if (
      currentUser.permissions.includes(PERMISSIONS.LEARNING_MODE_USE) ||
      canUpdateCourseByAuthor(currentUser, previewLesson.authorId) ||
      (await this.scormRepository.hasPublicCoursePreviewAccess(lessonId, currentUser.userId))
    ) {
      return;
    }

    throw new ForbiddenException(CONTENT_FORBIDDEN);
  }

  private async findReadyPackage(packageId: UUIDType) {
    const scormPackage = await this.scormRepository.findPackageById(packageId);

    if (!scormPackage || scormPackage.status !== SCORM_PACKAGE_STATUS.READY) {
      throw new NotFoundException(CONTENT_NOT_FOUND);
    }

    return scormPackage;
  }

  private async assertContentAccess({
    packageId,
    actor,
    previewLessonId,
  }: ScormContentAccessScope) {
    if (previewLessonId) return this.assertLessonPreviewAccess(packageId, previewLessonId, actor);

    if (actor.permissions.includes(PERMISSIONS.LEARNING_MODE_USE)) return;

    const access = await this.scormRepository.findPackageAccess(packageId, actor.userId);

    if (!access || (!access.isAssigned && !access.isFreemium)) {
      throw new ForbiddenException(CONTENT_FORBIDDEN);
    }
  }
}

const isMissingObjectError = (error: unknown) => {
  if (typeof error !== "object" || error === null) return false;

  const { name, Code } = error as { name?: string; Code?: string };

  return name === "NoSuchKey" || Code === "NoSuchKey";
};
