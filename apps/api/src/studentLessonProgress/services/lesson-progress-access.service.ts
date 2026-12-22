import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { COURSE_STATUSES, PERMISSIONS, hasPermission } from "@repo/shared";

import { canTrackLessonProgress } from "src/common/utils/lessonLearningAccess";
import { LessonProgressAccessRepository } from "src/studentLessonProgress/repositories/lesson-progress-access.repository";

import type { PermissionKey } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";
import type {
  EnsureDraftCourseProgressAllowedParams,
  LessonAccessDetails,
  LessonProgressAccessResult,
  ResolveTrackableLessonAccessParams,
} from "src/studentLessonProgress/studentLessonProgress.type";

@Injectable()
export class LessonProgressAccessService {
  constructor(private readonly lessonProgressAccessRepository: LessonProgressAccessRepository) {}

  /** Describes what the learner may do with a lesson's progress, without changing anything. */
  async getLessonProgressAccess(
    lessonId: UUIDType,
    studentId: UUIDType,
    userPermissions: PermissionKey[] = [],
    dbInstance?: DatabasePg,
  ): Promise<LessonProgressAccessResult | null> {
    const lessonAccessDetails = await this.lessonProgressAccessRepository.findLessonAccessDetails(
      lessonId,
      studentId,
      dbInstance,
    );

    if (!lessonAccessDetails) return null;

    const isLearningModeActive =
      await this.lessonProgressAccessRepository.hasStudentModeForLessonCourse(
        lessonId,
        studentId,
        dbInstance,
      );

    this.ensureDraftCourseProgressAllowed({
      courseStatus: lessonAccessDetails.courseStatus,
      isCourseAuthor: lessonAccessDetails.isCourseAuthor,
      isLearningModeActive,
      userPermissions,
    });

    return {
      ...lessonAccessDetails,
      isLearningModeActive,
      canTrackProgress: this.canTrackProgress(
        lessonAccessDetails,
        isLearningModeActive,
        userPermissions,
      ),
      isPublicCoursePreview: lessonAccessDetails.isPublicCoursePreview && !isLearningModeActive,
    };
  }

  /**
   * Guards every progress write: rejects previews, draft courses and lessons outside the learner's
   * course version, returns null when the learner's progress is not tracked, and enrolls learners
   * who study in learning mode.
   */
  async resolveTrackableLessonAccess({
    lessonId,
    studentId,
    userPermissions,
    dbInstance,
  }: ResolveTrackableLessonAccessParams): Promise<LessonAccessDetails | null> {
    const lessonAccessDetails = await this.lessonProgressAccessRepository.findLessonAccessDetails(
      lessonId,
      studentId,
      dbInstance,
    );

    if (!lessonAccessDetails) throw new NotFoundException("adminCourseView.errors.notFound.lesson");

    const isLearningModeActive =
      await this.lessonProgressAccessRepository.hasStudentModeForLessonCourse(
        lessonId,
        studentId,
        dbInstance,
      );

    this.ensurePublicPreviewIsNotTracked(
      lessonAccessDetails,
      isLearningModeActive,
      userPermissions,
    );

    this.ensureDraftCourseProgressAllowed({
      courseStatus: lessonAccessDetails.courseStatus,
      isCourseAuthor: lessonAccessDetails.isCourseAuthor,
      isLearningModeActive,
      userPermissions,
    });

    if (!this.canTrackProgress(lessonAccessDetails, isLearningModeActive, userPermissions))
      return null;

    if (!lessonAccessDetails.isInLearnerVersion) {
      throw new ForbiddenException("common.toast.lessonAccessDenied");
    }

    if (isLearningModeActive && !lessonAccessDetails.isAssigned) {
      await this.lessonProgressAccessRepository.upsertCourseEnrollment(
        lessonAccessDetails.courseId,
        studentId,
        dbInstance,
      );
    }

    return lessonAccessDetails;
  }

  /** The actor named in progress events: the caller when known, otherwise the learner. */
  async resolveProgressActor(
    userId: UUIDType,
    actor: ActorUserType | undefined,
    dbInstance?: DatabasePg,
  ): Promise<ActorUserType> {
    if (actor) return actor;

    const userIdentity = await this.lessonProgressAccessRepository.findUserIdentity(
      userId,
      dbInstance,
    );

    if (!userIdentity) throw new NotFoundException("adminUserView.error.userNotFound");

    const rolePermissions = await this.lessonProgressAccessRepository.findUserRolePermissions(
      userId,
      userIdentity.tenantId,
      dbInstance,
    );

    return {
      ...userIdentity,
      roleSlugs: [...new Set(rolePermissions.map(({ roleSlug }) => roleSlug))],
      permissions: [
        ...new Set(
          rolePermissions
            .map(({ permission }) => permission)
            .filter((permission): permission is PermissionKey => Boolean(permission)),
        ),
      ],
    };
  }

  private canTrackProgress(
    lessonAccessDetails: LessonAccessDetails,
    isLearningModeActive: boolean,
    userPermissions: PermissionKey[],
  ) {
    return canTrackLessonProgress(userPermissions, {
      hasEnrollment: Boolean(lessonAccessDetails.isAssigned),
      isCourseAuthor: lessonAccessDetails.isCourseAuthor,
      isLearningModeActive,
    });
  }

  private ensurePublicPreviewIsNotTracked(
    lessonAccessDetails: LessonAccessDetails,
    isLearningModeActive: boolean,
    userPermissions: PermissionKey[],
  ) {
    const isPreviewingPublicCourse =
      lessonAccessDetails.isPublicCoursePreview && !isLearningModeActive;

    if (isPreviewingPublicCourse && !hasPermission(userPermissions, PERMISSIONS.LEARNING_MODE_USE))
      throw new ForbiddenException("studentLessonView.validation.lessonAssignmentRequired");
  }

  private ensureDraftCourseProgressAllowed({
    courseStatus,
    isCourseAuthor,
    isLearningModeActive,
    userPermissions,
  }: EnsureDraftCourseProgressAllowedParams) {
    if (courseStatus !== COURSE_STATUSES.DRAFT) return;

    const canUpdateAllCourses = hasPermission(userPermissions, PERMISSIONS.COURSE_UPDATE);
    const isPreviewingAsCourseManager = canUpdateAllCourses || isCourseAuthor;

    if (isPreviewingAsCourseManager && !isLearningModeActive) return;

    throw new ForbiddenException("modernCourseView.draftCourseTooltip");
  }
}
