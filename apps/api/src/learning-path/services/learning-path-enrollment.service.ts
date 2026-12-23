import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { LEARNING_PATH_ENROLLMENT_TYPES, LEARNING_PATH_STATUSES, PERMISSIONS } from "@repo/shared";

import {
  getGroupManagerLearnerScopeCondition,
  shouldApplyGroupManagerScope,
} from "src/common/permissions/group-manager-scope.utils";
import { LearningPathCourseSyncEvent, EnrollLearningPathEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { users } from "src/storage/schema";

import { LEARNING_PATH_ERRORS } from "../constants/learning-path.errors";
import { LearningPathCourseRepository } from "../repositories/learning-path-course.repository";
import { LearningPathEnrollmentRepository } from "../repositories/learning-path-enrollment.repository";
import { LearningPathRepository } from "../repositories/learning-path.repository";

import { LearningPathAccessService } from "./learning-path-access.service";
import { LearningPathCourseSyncService } from "./learning-path-course-sync.service";

import type { LearningPathEnrolledStudentsFilters } from "../learning-path.repository.types";
import type { LearningPathGroupIdsBody, LearningPathStudentIdsBody } from "../learning-path.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class LearningPathEnrollmentService {
  constructor(
    private readonly learningPathAccessService: LearningPathAccessService,
    private readonly learningPathRepository: LearningPathRepository,
    private readonly learningPathEnrollmentRepository: LearningPathEnrollmentRepository,
    private readonly learningPathCourseRepository: LearningPathCourseRepository,
    private readonly learningPathCourseSyncService: LearningPathCourseSyncService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async enrollUsersToLearningPath(
    learningPathId: UUIDType,
    body: LearningPathStudentIdsBody,
    currentUser: CurrentUserType,
  ) {
    this.learningPathAccessService.assertPermission(
      currentUser,
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    );

    if (body.studentIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.STUDENT_IDS_EMPTY);
    }

    const uniqueStudentIds = Array.from(new Set(body.studentIds));

    return this.enrollStudentIdsToLearningPath(learningPathId, uniqueStudentIds, currentUser);
  }

  async enrollCurrentUserToLearningPath(learningPathId: UUIDType, currentUser: CurrentUserType) {
    this.learningPathAccessService.assertReadPermission(currentUser);

    const learningPath =
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId);

    if (learningPath.status !== LEARNING_PATH_STATUSES.PUBLISHED) {
      throw new ForbiddenException(LEARNING_PATH_ERRORS.MISSING_PERMISSION);
    }

    return this.enrollStudentIdsToLearningPath(learningPathId, [currentUser.userId], currentUser);
  }

  private async enrollStudentIdsToLearningPath(
    learningPathId: UUIDType,
    studentIds: UUIDType[],
    currentUser: CurrentUserType,
  ) {
    if (studentIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.STUDENT_IDS_EMPTY);
    }

    return this.learningPathRepository.runInTransaction(async (trx) => {
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId, trx);

      const newStudentIds = await this.learningPathEnrollmentRepository.getNotEnrolledUserIds(
        learningPathId,
        studentIds,
        trx,
      );

      const courseIds = await this.learningPathCourseRepository.getLearningPathCourseIds(
        learningPathId,
        trx,
      );

      await this.learningPathEnrollmentRepository.insertStudentLearningPaths(
        learningPathId,
        newStudentIds,
        LEARNING_PATH_ENROLLMENT_TYPES.DIRECT,
        currentUser.tenantId,
        trx,
      );

      await this.learningPathEnrollmentRepository.insertStudentLearningPathCourses(
        learningPathId,
        newStudentIds,
        courseIds,
        currentUser.tenantId,
        trx,
      );

      await this.outboxPublisher.publish(
        new LearningPathCourseSyncEvent({ tenantId: currentUser.tenantId, learningPathId }),
        trx,
      );

      if (newStudentIds.length > 0) {
        await this.outboxPublisher.publish(
          new EnrollLearningPathEvent({
            learningPathId,
            actor: currentUser,
            userIds: newStudentIds,
          }),
          trx,
        );
      }

      return {
        learningPathId,
        studentIds: newStudentIds,
      };
    });
  }

  async getStudentsWithEnrollmentDate(
    learningPathId: UUIDType,
    query: LearningPathEnrolledStudentsFilters,
    currentUser: CurrentUserType,
  ) {
    const isManagerScope = shouldApplyGroupManagerScope(currentUser, [
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    ]);

    if (!isManagerScope) {
      this.learningPathAccessService.assertPermission(
        currentUser,
        PERMISSIONS.LEARNING_PATH_ENROLLMENT,
      );
    }

    await this.learningPathAccessService.ensureLearningPathExists(learningPathId);

    await this.learningPathAccessService.assertLearningPathInManagerScope(
      learningPathId,
      currentUser,
      [PERMISSIONS.LEARNING_PATH_ENROLLMENT],
    );

    const learnerScope = getGroupManagerLearnerScopeCondition(currentUser, users.id, [
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    ]);

    if (learnerScope && query.groups?.length) {
      const requestedGroupIds = [...new Set(query.groups)];

      const managedGroupIds = await this.learningPathEnrollmentRepository.getManagedGroupIds(
        currentUser.userId,
        requestedGroupIds,
      );

      if (managedGroupIds.length !== requestedGroupIds.length) {
        throw new NotFoundException(LEARNING_PATH_ERRORS.NOT_FOUND);
      }
    }

    return this.learningPathEnrollmentRepository.getStudentsWithEnrollmentDate({
      learningPathId,
      ...query,
      learnerScope,
      managedByUserId: learnerScope ? currentUser.userId : undefined,
    });
  }

  async unenrollUsersFromLearningPath(
    learningPathId: UUIDType,
    body: LearningPathStudentIdsBody,
    currentUser: CurrentUserType,
  ) {
    this.learningPathAccessService.assertPermission(
      currentUser,
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    );

    if (body.studentIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.STUDENT_IDS_EMPTY);
    }

    const uniqueStudentIds = Array.from(new Set(body.studentIds));

    return this.learningPathRepository.runInTransaction(async (trx) => {
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId, trx);

      const studentsToKeepByGroup =
        await this.learningPathEnrollmentRepository.getDirectlyEnrolledStudentIdsWithGroupAccess(
          learningPathId,
          uniqueStudentIds,
          trx,
        );

      const studentsToUnenroll =
        await this.learningPathEnrollmentRepository.getDirectlyEnrolledStudentIdsWithoutGroupAccess(
          learningPathId,
          uniqueStudentIds,
          trx,
        );

      await this.learningPathEnrollmentRepository.updateStudentLearningPathEnrollmentType(
        learningPathId,
        studentsToKeepByGroup,
        LEARNING_PATH_ENROLLMENT_TYPES.GROUP,
        trx,
      );

      await this.learningPathCourseSyncService.removeLearningPathCourseAccess(
        learningPathId,
        studentsToUnenroll,
        trx,
      );

      await this.learningPathEnrollmentRepository.deleteStudentLearningPaths(
        learningPathId,
        studentsToUnenroll,
        trx,
      );

      return {
        learningPathId,
        studentIds: [...studentsToKeepByGroup, ...studentsToUnenroll],
      };
    });
  }

  async enrollGroupsToLearningPath(
    learningPathId: UUIDType,
    body: LearningPathGroupIdsBody,
    currentUser: CurrentUserType,
  ) {
    this.learningPathAccessService.assertPermission(
      currentUser,
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    );

    if (body.groupIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.GROUP_IDS_EMPTY);
    }

    const uniqueGroupIds = Array.from(new Set(body.groupIds));

    return this.learningPathRepository.runInTransaction(async (trx) => {
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId, trx);

      const existingGroupIds = await this.learningPathEnrollmentRepository.getExistingGroupIds(
        uniqueGroupIds,
        trx,
      );

      await this.learningPathEnrollmentRepository.insertGroupLearningPaths(
        learningPathId,
        existingGroupIds,
        currentUser.tenantId,
        trx,
      );

      const studentIds =
        await this.learningPathEnrollmentRepository.getNotEnrolledStudentIdsByGroupIds(
          learningPathId,
          existingGroupIds,
          trx,
        );

      const courseIds = await this.learningPathCourseRepository.getLearningPathCourseIds(
        learningPathId,
        trx,
      );

      await this.learningPathEnrollmentRepository.insertStudentLearningPaths(
        learningPathId,
        studentIds,
        LEARNING_PATH_ENROLLMENT_TYPES.GROUP,
        currentUser.tenantId,
        trx,
      );

      await this.learningPathEnrollmentRepository.insertStudentLearningPathCourses(
        learningPathId,
        studentIds,
        courseIds,
        currentUser.tenantId,
        trx,
      );

      await this.outboxPublisher.publish(
        new LearningPathCourseSyncEvent({ tenantId: currentUser.tenantId, learningPathId }),
        trx,
      );

      if (studentIds.length > 0) {
        await this.outboxPublisher.publish(
          new EnrollLearningPathEvent({
            learningPathId,
            actor: currentUser,
            userIds: studentIds,
            groupIds: existingGroupIds,
          }),
          trx,
        );
      }

      return {
        learningPathId,
        groupIds: existingGroupIds,
        studentIds,
      };
    });
  }

  async unenrollGroupsFromLearningPath(
    learningPathId: UUIDType,
    body: LearningPathGroupIdsBody,
    currentUser: CurrentUserType,
  ) {
    this.learningPathAccessService.assertPermission(
      currentUser,
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    );

    if (body.groupIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.GROUP_IDS_EMPTY);
    }

    const uniqueGroupIds = Array.from(new Set(body.groupIds));

    return this.learningPathRepository.runInTransaction(async (trx) => {
      await this.learningPathAccessService.ensureLearningPathExists(learningPathId, trx);

      const enrolledGroupIds = await this.learningPathEnrollmentRepository.getEnrolledGroupIds(
        learningPathId,
        uniqueGroupIds,
        trx,
      );

      const impactedStudentIds =
        await this.learningPathEnrollmentRepository.getStudentIdsByGroupIds(enrolledGroupIds, trx);

      const studentsToUnenroll =
        await this.learningPathEnrollmentRepository.getGroupEnrolledStudentIdsWithoutOtherGroupAccess(
          learningPathId,
          enrolledGroupIds,
          trx,
        );

      await this.learningPathEnrollmentRepository.deleteGroupLearningPaths(
        learningPathId,
        enrolledGroupIds,
        trx,
      );

      await this.learningPathCourseSyncService.removeLearningPathCourseAccess(
        learningPathId,
        studentsToUnenroll,
        trx,
      );

      await this.learningPathEnrollmentRepository.deleteStudentLearningPaths(
        learningPathId,
        studentsToUnenroll,
        trx,
      );

      return {
        learningPathId,
        groupIds: enrolledGroupIds,
        studentIds: impactedStudentIds,
      };
    });
  }
}
