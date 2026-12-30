import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PERMISSIONS, type PermissionKey } from "@repo/shared";

import { getGroupManagerLearningPathScopeCondition } from "src/common/permissions/group-manager-scope.utils";
import { hasAnyPermission, hasPermission } from "src/common/permissions/permission.utils";
import { learningPaths } from "src/storage/schema";

import { LEARNING_PATH_ERRORS } from "../constants/learning-path.errors";
import { LearningPathRepository } from "../repositories/learning-path.repository";

import type { ExistingLearningPath } from "../learning-path.types";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class LearningPathAccessService {
  constructor(private readonly learningPathRepository: LearningPathRepository) {}

  assertPermission(currentUser: CurrentUserType, permission: PermissionKey) {
    if (!hasPermission(currentUser.permissions, permission)) {
      throw new ForbiddenException(LEARNING_PATH_ERRORS.MISSING_PERMISSION);
    }
  }

  assertReadPermission(currentUser: CurrentUserType) {
    if (
      !hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.LEARNING_PATH_READ,
        PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
      ])
    ) {
      throw new ForbiddenException(LEARNING_PATH_ERRORS.MISSING_PERMISSION);
    }
  }

  assertUpdatePermission(currentUser: CurrentUserType, learningPath: ExistingLearningPath) {
    if (hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_UPDATE)) return;

    if (
      hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_UPDATE_OWN) &&
      learningPath.authorId === currentUser.userId
    ) {
      return;
    }

    throw new ForbiddenException(LEARNING_PATH_ERRORS.MISSING_PERMISSION);
  }

  assertCourseUpdatePermission(currentUser: CurrentUserType, learningPath: ExistingLearningPath) {
    if (hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE)) return;

    if (
      hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN) &&
      learningPath.authorId === currentUser.userId
    ) {
      return;
    }

    throw new ForbiddenException(LEARNING_PATH_ERRORS.MISSING_PERMISSION);
  }

  canReadAllLearningPaths(currentUser: CurrentUserType) {
    return hasAnyPermission(currentUser.permissions, [
      PERMISSIONS.LEARNING_PATH_UPDATE,
      PERMISSIONS.LEARNING_PATH_DELETE,
      PERMISSIONS.LEARNING_PATH_COURSE_UPDATE,
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
      PERMISSIONS.LEARNING_PATH_EXPORT,
    ]);
  }

  canReadOwnLearningPaths(currentUser: CurrentUserType) {
    return hasAnyPermission(currentUser.permissions, [
      PERMISSIONS.LEARNING_PATH_UPDATE_OWN,
      PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN,
    ]);
  }

  canUpdateLearningPathCourses(
    currentUser: CurrentUserType,
    learningPath: Pick<ExistingLearningPath, "authorId">,
  ) {
    return (
      hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE) ||
      (hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN) &&
        learningPath.authorId === currentUser.userId)
    );
  }

  async ensureLearningPathExists(learningPathId: UUIDType, dbInstance?: DatabasePg) {
    const learningPath = await this.learningPathRepository.findLearningPathById(
      learningPathId,
      dbInstance,
    );

    if (!learningPath) {
      throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
    }

    return learningPath;
  }

  /** Group managers only reach paths assigned to their groups; others answer 404, not 403, to avoid leaking existence. Users outside manager scope pass. */
  async assertLearningPathInManagerScope(
    learningPathId: UUIDType,
    currentUser: CurrentUserType,
    permissions: PermissionKey[],
  ) {
    const managerScope = getGroupManagerLearningPathScopeCondition(
      currentUser,
      learningPaths.id,
      permissions,
    );

    if (!managerScope) return;

    const isInScope = await this.learningPathRepository.isLearningPathInScope(
      learningPathId,
      managerScope,
    );

    if (!isInScope) throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
  }
}
