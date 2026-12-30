import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import {
  LearningPathCourseAddedEvent,
  LearningPathCourseRemovedEvent,
  LearningPathCourseSyncEvent,
} from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";

import { LEARNING_PATH_ERRORS } from "../constants/learning-path.errors";
import { LearningPathCourseRepository } from "../repositories/learning-path-course.repository";
import { LearningPathRepository } from "../repositories/learning-path.repository";

import { LearningPathAccessService } from "./learning-path-access.service";
import { LearningPathExportService } from "./learning-path-export.service";

import type { LearningPathCourseIdsBody } from "../learning-path.schema";
import type { UUIDType, DatabasePg } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class LearningPathCourseService {
  constructor(
    private readonly learningPathAccessService: LearningPathAccessService,
    private readonly learningPathRepository: LearningPathRepository,
    private readonly learningPathCourseRepository: LearningPathCourseRepository,
    private readonly learningPathExportService: LearningPathExportService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async addCoursesToLearningPath(
    learningPathId: UUIDType,
    body: LearningPathCourseIdsBody,
    currentUser: CurrentUserType,
  ) {
    if (body.courseIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.COURSE_IDS_EMPTY);
    }

    const addedCourses = await this.learningPathRepository.runInTransaction(async (trx) => {
      const learningPath = await this.learningPathAccessService.ensureLearningPathExists(
        learningPathId,
        trx,
      );
      this.learningPathAccessService.assertCourseUpdatePermission(currentUser, learningPath);

      const uniqueCourseIds = Array.from(new Set(body.courseIds));

      if (uniqueCourseIds.length !== body.courseIds.length) {
        throw new BadRequestException(LEARNING_PATH_ERRORS.COURSE_IDS_UNIQUE);
      }

      const existingPathCourseIds =
        await this.learningPathCourseRepository.getLearningPathCourseIds(learningPathId, trx);

      const alreadyAssignedCourseIds = uniqueCourseIds.filter((courseId) =>
        existingPathCourseIds.includes(courseId),
      );

      if (alreadyAssignedCourseIds.length > 0) {
        throw new ConflictException(LEARNING_PATH_ERRORS.COURSE_ALREADY_EXISTS);
      }

      const existingCourses = await this.learningPathCourseRepository.getCoursesByIds(
        uniqueCourseIds,
        trx,
      );

      if (existingCourses.length !== uniqueCourseIds.length) {
        throw new NotFoundException(LEARNING_PATH_ERRORS.COURSE_NOT_FOUND);
      }

      const maxDisplayOrder = await this.learningPathCourseRepository.getMaxDisplayOrder(
        learningPathId,
        trx,
      );

      const addedCourses = await this.learningPathCourseRepository.insertLearningPathCourses(
        learningPathId,
        uniqueCourseIds,
        maxDisplayOrder,
        currentUser.tenantId,
        trx,
      );

      await this.learningPathExportService.queueSyncForSourceLearningPath(
        learningPathId,
        "add-learning-path-course",
      );

      await Promise.all(
        addedCourses.map((course) =>
          this.publishLearningPathCourseAddedEvent(
            learningPathId,
            course.courseId,
            currentUser.tenantId,
            trx,
          ),
        ),
      );

      return addedCourses;
    });

    return addedCourses;
  }

  async removeCourseFromLearningPath(
    learningPathId: UUIDType,
    courseId: UUIDType,
    currentUser: CurrentUserType,
  ) {
    const removedCourse = await this.learningPathRepository.runInTransaction(async (trx) => {
      const learningPath = await this.learningPathAccessService.ensureLearningPathExists(
        learningPathId,
        trx,
      );
      this.learningPathAccessService.assertCourseUpdatePermission(currentUser, learningPath);

      const removedCourse = await this.learningPathCourseRepository.removeLearningPathCourse(
        learningPathId,
        courseId,
        trx,
      );

      if (!removedCourse) {
        throw new NotFoundException(LEARNING_PATH_ERRORS.COURSE_LINK_NOT_FOUND);
      }

      await this.learningPathCourseRepository.shiftCoursesAfterRemoval(
        learningPathId,
        removedCourse.displayOrder,
        trx,
      );

      await this.learningPathExportService.queueSyncForSourceLearningPath(
        learningPathId,
        "remove-learning-path-course",
      );

      await this.publishLearningPathCourseRemovedEvent(
        learningPathId,
        courseId,
        currentUser.tenantId,
        trx,
      );

      return removedCourse;
    });

    return removedCourse;
  }

  async reorderLearningPathCourses(
    learningPathId: UUIDType,
    body: LearningPathCourseIdsBody,
    currentUser: CurrentUserType,
  ) {
    if (body.courseIds.length === 0) {
      throw new BadRequestException(LEARNING_PATH_ERRORS.COURSE_IDS_EMPTY);
    }

    const result = await this.learningPathRepository.runInTransaction(async (trx) => {
      const learningPath = await this.learningPathAccessService.ensureLearningPathExists(
        learningPathId,
        trx,
      );
      this.learningPathAccessService.assertCourseUpdatePermission(currentUser, learningPath);

      const currentCourseIds = await this.learningPathCourseRepository.getLearningPathCourseIds(
        learningPathId,
        trx,
      );

      if (currentCourseIds.length !== body.courseIds.length) {
        throw new BadRequestException(LEARNING_PATH_ERRORS.COURSE_IDS_MISMATCH);
      }

      const currentCourseSet = new Set(currentCourseIds);
      const nextCourseSet = new Set(body.courseIds);

      if (currentCourseSet.size !== nextCourseSet.size) {
        throw new BadRequestException(LEARNING_PATH_ERRORS.COURSE_IDS_MISMATCH);
      }

      for (const courseId of currentCourseIds) {
        if (!nextCourseSet.has(courseId)) {
          throw new BadRequestException(LEARNING_PATH_ERRORS.COURSE_IDS_MISMATCH);
        }
      }

      const offset = body.courseIds.length + 1000;

      await this.learningPathCourseRepository.temporarilyOffsetDisplayOrder(
        learningPathId,
        offset,
        trx,
      );

      for (const [index, courseId] of body.courseIds.entries()) {
        await this.learningPathCourseRepository.setDisplayOrder(
          learningPathId,
          courseId,
          index + 1,
          trx,
        );
      }

      await this.learningPathExportService.queueSyncForSourceLearningPath(
        learningPathId,
        "reorder-learning-path-courses",
      );

      if (learningPath.sequenceEnabled) {
        await this.outboxPublisher.publish(
          new LearningPathCourseSyncEvent({
            tenantId: currentUser.tenantId,
            learningPathId: learningPathId,
          }),
          trx,
        );
      }

      return {
        learningPathId,
        courseIds: body.courseIds,
      };
    });

    return result;
  }

  private async publishLearningPathCourseAddedEvent(
    learningPathId: UUIDType,
    courseId: UUIDType,
    tenantId: UUIDType,
    dbInstance: DatabasePg,
  ) {
    await this.outboxPublisher.publish(
      new LearningPathCourseAddedEvent({
        tenantId,
        learningPathId,
        courseId,
      }),
      dbInstance,
    );
  }

  private async publishLearningPathCourseRemovedEvent(
    learningPathId: UUIDType,
    courseId: UUIDType,
    tenantId: UUIDType,
    dbInstance: DatabasePg,
  ) {
    await this.outboxPublisher.publish(
      new LearningPathCourseRemovedEvent({
        tenantId,
        learningPathId,
        courseId,
      }),
      dbInstance,
    );
  }
}
