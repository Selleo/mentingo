import { Injectable } from "@nestjs/common";
import {
  COURSE_ENROLLMENT,
  LEARNING_PATH_ENROLLMENT_TYPES,
  LEARNING_PATH_PROGRESS_STATUSES,
  type LearningPathProgressStatus,
} from "@repo/shared";

import { CourseService } from "src/courses/course.service";
import {
  CompleteLearningPathEvent,
  EnrollLearningPathEvent,
  StartLearningPathEvent,
} from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";

import { LearningPathCertificateRepository } from "../repositories/learning-path-certificate.repository";
import { LearningPathCourseRepository } from "../repositories/learning-path-course.repository";
import { LearningPathEnrollmentRepository } from "../repositories/learning-path-enrollment.repository";
import { LearningPathProgressRepository } from "../repositories/learning-path-progress.repository";
import { LearningPathRepository } from "../repositories/learning-path.repository";

import { LearningPathCertificateService } from "./learning-path-certificate.service";
import { LearningPathProgressService } from "./learning-path-progress.service";

import type { LearningPathCourseLink } from "../learning-path.types";
import type { DatabasePg, UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";

const PATH_LINK_ENROLLMENT_TIME_TOLERANCE_MS = 1000;

@Injectable()
export class LearningPathCourseSyncService {
  constructor(
    private readonly learningPathRepository: LearningPathRepository,
    private readonly learningPathCourseRepository: LearningPathCourseRepository,
    private readonly learningPathEnrollmentRepository: LearningPathEnrollmentRepository,
    private readonly learningPathProgressRepository: LearningPathProgressRepository,
    private readonly learningPathCertificateRepository: LearningPathCertificateRepository,
    private readonly courseService: CourseService,
    private readonly learningPathCertificateService: LearningPathCertificateService,
    private readonly learningPathProgressService: LearningPathProgressService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async syncLearningPathEnrollments(learningPathId: string) {
    const learningPath = await this.learningPathRepository.findLearningPathById(learningPathId);

    if (!learningPath) return;

    const [studentIds, courseLinks] = await Promise.all([
      this.learningPathEnrollmentRepository.getLearningPathStudentIds(learningPathId),
      this.learningPathCourseRepository.getLearningPathCourses(learningPathId),
    ]);

    if (!studentIds.length) return;

    if (!courseLinks.length) {
      await Promise.all(
        studentIds.map(async (studentId) => {
          await this.clearLearningPathEnrollment(learningPathId, studentId);
          await this.recalculateStudentLearningPathProgress(learningPathId, studentId);
        }),
      );

      return;
    }

    for (const studentId of studentIds) {
      await this.syncStudentLearningPath(
        learningPathId,
        studentId,
        courseLinks,
        learningPath.sequenceEnabled,
      );
    }
  }

  async syncStudentLearningPathsForFinishedCourse(studentId: string, courseId: string) {
    const pathIds = await this.learningPathProgressRepository.getLearningPathIdsForStudentCourse(
      studentId,
      courseId,
    );

    for (const { learningPathId } of pathIds) {
      await this.syncStudentLearningPath(learningPathId, studentId);
    }
  }

  async syncStudentLearningPathsForStartedCourse(
    studentId: string,
    courseId: string,
    actor: ActorUserType,
  ) {
    const pathIds = await this.learningPathProgressRepository.getLearningPathIdsForStudentCourse(
      studentId,
      courseId,
    );

    for (const { learningPathId } of pathIds) {
      const enrollment = await this.learningPathProgressRepository.getStudentLearningPathEnrollment(
        learningPathId,
        studentId,
      );

      if (!enrollment || enrollment.progress !== LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED) {
        continue;
      }

      await this.learningPathProgressRepository.updateStudentLearningPathProgress(
        learningPathId,
        studentId,
        LEARNING_PATH_PROGRESS_STATUSES.IN_PROGRESS,
        null,
      );

      await this.outboxPublisher.publish(
        new StartLearningPathEvent({
          learningPathId,
          userId: studentId,
          actor,
        }),
      );
    }
  }

  async syncLearningPathEnrollmentsForGroupMember(
    groupId: string,
    studentId: string,
    tenantId: string,
    actor?: ActorUserType,
  ) {
    const pathIds =
      await this.learningPathEnrollmentRepository.getLearningPathIdsByGroupId(groupId);

    for (const { learningPathId } of pathIds) {
      const newStudentIds = await this.learningPathEnrollmentRepository.getNotEnrolledUserIds(
        learningPathId,
        [studentId],
      );

      if (newStudentIds.length) {
        const courseIds =
          await this.learningPathCourseRepository.getLearningPathCourseIds(learningPathId);

        await this.learningPathEnrollmentRepository.insertStudentLearningPaths(
          learningPathId,
          newStudentIds,
          LEARNING_PATH_ENROLLMENT_TYPES.GROUP,
          tenantId,
        );
        await this.learningPathEnrollmentRepository.insertStudentLearningPathCourses(
          learningPathId,
          newStudentIds,
          courseIds,
          tenantId,
        );

        if (actor) {
          await this.outboxPublisher.publish(
            new EnrollLearningPathEvent({
              learningPathId,
              actor,
              userIds: newStudentIds,
              groupIds: [groupId],
            }),
          );
        }
      }

      await this.syncStudentLearningPath(learningPathId, studentId);
    }
  }

  async removeLearningPathCourseAccess(
    learningPathId: string,
    studentIds: string[],
    dbInstance?: DatabasePg,
  ) {
    for (const studentId of studentIds) {
      await this.clearLearningPathEnrollment(learningPathId, studentId, dbInstance);
    }
  }

  private async syncStudentLearningPath(
    learningPathId: string,
    studentId: string,
    courseLinks?: LearningPathCourseLink[],
    sequenceEnabled?: boolean,
  ) {
    const learningPath =
      sequenceEnabled === undefined
        ? await this.learningPathRepository.findLearningPathById(learningPathId)
        : null;
    const currentCourseLinks =
      courseLinks ??
      (await this.learningPathCourseRepository.getLearningPathCourses(learningPathId));
    const shouldUseSequence = sequenceEnabled ?? learningPath?.sequenceEnabled ?? false;

    const [studentCourseRows, existingPathLinks] = await Promise.all([
      this.learningPathProgressRepository.getStudentCourseProgressByCourseIds(
        studentId,
        currentCourseLinks.map(({ courseId }) => courseId),
      ),
      this.learningPathProgressRepository.getStudentLearningPathCourseLinks(
        learningPathId,
        studentId,
      ),
    ]);

    const existingPathCourseIds = new Set(existingPathLinks.map(({ courseId }) => courseId));
    const currentPathCourseIds = new Set(currentCourseLinks.map(({ courseId }) => courseId));

    const removedCourseIds = [...existingPathCourseIds].filter(
      (courseId) => !currentPathCourseIds.has(courseId),
    );
    const addedCourseIds = currentCourseLinks
      .map(({ courseId }) => courseId)
      .filter((courseId) => !existingPathCourseIds.has(courseId));

    if (removedCourseIds.length) {
      await this.removeStudentLearningPathCourseLinks(learningPathId, studentId, removedCourseIds);
    }

    const insertedPathLinks = await this.addStudentLearningPathCourseLinks(
      learningPathId,
      studentId,
      addedCourseIds,
    );
    const activePathLinks = existingPathLinks
      .filter(({ courseId }) => currentPathCourseIds.has(courseId))
      .concat(insertedPathLinks);

    await this.syncStudentCourseEnrollments(
      learningPathId,
      studentId,
      currentCourseLinks,
      activePathLinks,
      studentCourseRows,
      shouldUseSequence,
    );

    await this.recalculateStudentLearningPathProgress(learningPathId, studentId);
  }

  private async addStudentLearningPathCourseLinks(
    learningPathId: string,
    studentId: string,
    courseIds: string[],
  ) {
    return this.learningPathProgressRepository.insertStudentLearningPathCourseLinks(
      learningPathId,
      studentId,
      courseIds,
    );
  }

  private async removeStudentLearningPathCourseLinks(
    learningPathId: string,
    studentId: string,
    courseIds: string[],
    dbInstance?: DatabasePg,
  ) {
    if (!courseIds.length) return;

    const removedLinks =
      await this.learningPathProgressRepository.deleteStudentLearningPathCourseLinks(
        learningPathId,
        studentId,
        courseIds,
        dbInstance,
      );
    const removableCourseIds = await this.resolveRemovableCourseIds(
      learningPathId,
      studentId,
      removedLinks,
      false,
      dbInstance,
    );

    if (!removableCourseIds.length) return;

    await this.courseService.markStudentCoursesNotEnrolled(
      studentId,
      removableCourseIds,
      dbInstance,
    );
  }

  private async syncStudentCourseEnrollments(
    learningPathId: string,
    studentId: string,
    courseLinks: LearningPathCourseLink[],
    pathLinks: Array<{ courseId: UUIDType; createdAt: string }>,
    studentCourseRows: Array<{ courseId: string; progress: string; completedAt: string | null }>,
    sequenceEnabled: boolean,
  ) {
    const progressByCourseId = new Map(studentCourseRows.map((row) => [row.courseId, row]));
    const pathLinkCreatedAtByCourseId = new Map(
      pathLinks.map(({ courseId, createdAt }) => [courseId, createdAt]),
    );

    let locked = false;

    for (const courseLink of courseLinks) {
      const courseProgress = progressByCourseId.get(courseLink.courseId);
      const isCompleted = courseProgress?.completedAt != null;
      const shouldEnroll = !sequenceEnabled || !locked || isCompleted;

      if (shouldEnroll) {
        await this.enrollStudentCourse(studentId, courseLink.courseId);
        await this.courseService.createCourseDependencies(courseLink.courseId, studentId, null);
      } else {
        await this.unenrollStudentCourse(
          learningPathId,
          studentId,
          courseLink.courseId,
          pathLinkCreatedAtByCourseId.get(courseLink.courseId),
        );
      }

      if (sequenceEnabled && !isCompleted) {
        locked = true;
      }
    }
  }

  private async resolveRemovableCourseIds(
    learningPathId: string,
    studentId: string,
    pathLinks: Array<{ courseId: string; createdAt?: string }>,
    includeMissingEnrollment: boolean,
    dbInstance?: DatabasePg,
  ) {
    const courseIds = pathLinks.map(({ courseId }) => courseId);

    if (!courseIds.length) return [];

    const [otherPathCourseIds, courseEnrollments] = await Promise.all([
      this.learningPathProgressRepository.getCourseIdsWithOtherLearningPathAccess(
        learningPathId,
        studentId,
        courseIds,
        dbInstance,
      ),
      this.courseService.getStudentCourseEnrollments(studentId, courseIds, dbInstance),
    ]);
    const courseIdsWithOtherPathAccess = new Set(otherPathCourseIds);
    const enrollmentByCourseId = new Map(
      courseEnrollments.map((enrollment) => [enrollment.courseId, enrollment]),
    );

    return pathLinks
      .filter(({ courseId, createdAt }) => {
        if (courseIdsWithOtherPathAccess.has(courseId)) return false;

        const enrollment = enrollmentByCourseId.get(courseId);
        if (!enrollment) return includeMissingEnrollment;

        return !this.isEnrollmentGrantedOutsidePath(enrollment, createdAt);
      })
      .map(({ courseId }) => courseId);
  }

  private isEnrollmentGrantedOutsidePath(
    enrollment: {
      enrolledAt: string | null;
      enrolledByGroupId: string | null;
      status: string;
    },
    pathLinkCreatedAt?: string,
  ) {
    if (enrollment.status !== COURSE_ENROLLMENT.ENROLLED) return false;
    if (enrollment.enrolledByGroupId) return true;
    if (!enrollment.enrolledAt || !pathLinkCreatedAt) return false;

    const enrolledAt = new Date(enrollment.enrolledAt).getTime();
    const linkedAt = new Date(pathLinkCreatedAt).getTime();

    return enrolledAt < linkedAt || enrolledAt - linkedAt > PATH_LINK_ENROLLMENT_TIME_TOLERANCE_MS;
  }

  private async enrollStudentCourse(studentId: string, courseId: string) {
    const [existingEnrollment] = await this.courseService.getStudentCourseEnrollments(studentId, [
      courseId,
    ]);

    if (existingEnrollment?.status === COURSE_ENROLLMENT.ENROLLED) {
      return;
    }

    if (existingEnrollment?.enrolledByGroupId) {
      await this.courseService.activateStudentCourseEnrollment(courseId, studentId);

      return;
    }

    await this.courseService.createStudentCourse(courseId, studentId, null, null);
  }

  private async unenrollStudentCourse(
    learningPathId: string,
    studentId: string,
    courseId: string,
    pathLinkCreatedAt?: string,
  ) {
    const removableCourseIds = await this.resolveRemovableCourseIds(
      learningPathId,
      studentId,
      [{ courseId, createdAt: pathLinkCreatedAt }],
      true,
    );

    if (!removableCourseIds.length) return;

    await this.courseService.markStudentCoursesNotEnrolled(studentId, removableCourseIds);
  }

  private async clearLearningPathEnrollment(
    learningPathId: string,
    studentId: string,
    dbInstance?: DatabasePg,
  ) {
    const existingPathLinks =
      await this.learningPathProgressRepository.getStudentLearningPathCourseLinks(
        learningPathId,
        studentId,
        dbInstance,
      );

    if (!existingPathLinks.length) return;

    await this.removeStudentLearningPathCourseLinks(
      learningPathId,
      studentId,
      existingPathLinks.map(({ courseId }) => courseId),
      dbInstance,
    );
  }

  private async recalculateStudentLearningPathProgress(learningPathId: string, studentId: string) {
    const learningPath = await this.learningPathRepository.findLearningPathById(learningPathId);
    const progressState = await this.learningPathProgressService.getLearningPathProgressState(
      learningPathId,
      studentId,
    );

    const completedCourses = progressState.studentCourseProgressRows.filter(
      (row) => row.completedAt != null,
    );

    const hasStartedCourses = progressState.studentCourseProgressRows.some(
      (row) => row.progress === "in_progress" || row.completedAt != null,
    );

    const newProgress = this.resolveLearningPathProgress(
      progressState.courses.length,
      completedCourses.length,
      hasStartedCourses,
    );

    const enrollment = await this.learningPathProgressRepository.getStudentLearningPathEnrollment(
      learningPathId,
      studentId,
    );
    const previousProgress = enrollment?.progress ?? LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED;

    await this.learningPathProgressRepository.updateStudentLearningPathProgress(
      learningPathId,
      studentId,
      newProgress,
      this.resolveLearningPathCompletedAt(progressState.courses.length, completedCourses),
    );

    await this.publishProgressTransitionEvents(
      previousProgress,
      newProgress,
      learningPathId,
      studentId,
    );

    if (
      learningPath?.includesCertificate &&
      progressState.courses.length > 0 &&
      completedCourses.length === progressState.courses.length
    ) {
      const existingCertificate =
        await this.learningPathCertificateRepository.findLearningPathCertificateByUserAndPath(
          studentId,
          learningPathId,
        );

      if (!existingCertificate) {
        await this.learningPathCertificateService.createLearningPathCertificate(
          studentId,
          learningPathId,
        );
      }
    }
  }

  private async publishProgressTransitionEvents(
    previousProgress: LearningPathProgressStatus,
    newProgress: LearningPathProgressStatus,
    learningPathId: string,
    studentId: string,
  ) {
    if (previousProgress === newProgress) return;

    const isStarted =
      previousProgress === LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED &&
      newProgress === LEARNING_PATH_PROGRESS_STATUSES.IN_PROGRESS;

    const isCompleted = newProgress === LEARNING_PATH_PROGRESS_STATUSES.COMPLETED;

    if (!isStarted && !isCompleted) return;

    const actor: ActorUserType | null =
      await this.learningPathProgressRepository.getStudentActorInfo(studentId);

    if (!actor) return;

    const eventPayload = { learningPathId, actor, userId: studentId };

    if (isStarted) {
      await this.outboxPublisher.publish(new StartLearningPathEvent(eventPayload));
      return;
    }

    await this.outboxPublisher.publish(new CompleteLearningPathEvent(eventPayload));
  }

  private resolveLearningPathProgress(
    totalCourses: number,
    completedCourses: number,
    hasStartedCourses = false,
  ) {
    if (totalCourses === 0) {
      return LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED;
    }

    if (totalCourses === completedCourses) {
      return LEARNING_PATH_PROGRESS_STATUSES.COMPLETED;
    }

    if (completedCourses > 0 || hasStartedCourses) {
      return LEARNING_PATH_PROGRESS_STATUSES.IN_PROGRESS;
    }

    return LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED;
  }

  private resolveLearningPathCompletedAt(
    totalCourses: number,
    completedCourses: Array<{ completedAt: string | null }>,
  ) {
    if (totalCourses === 0 || completedCourses.length !== totalCourses) return null;

    return (
      completedCourses
        .map(({ completedAt }) => completedAt)
        .filter((completedAt): completedAt is string => completedAt !== null)
        .sort()
        .at(-1) ?? null
    );
  }
}
