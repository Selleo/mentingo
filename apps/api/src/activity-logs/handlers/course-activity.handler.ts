import { Injectable } from "@nestjs/common";

import {
  BulkUpdateCourseCategoryEvent,
  BulkUpdateCourseStatusEvent,
  UserCourseFinishedEvent,
  CourseStartedEvent,
  CreateCourseEvent,
  DeleteCourseEvent,
  UpdateCourseEvent,
  EnrollCourseEvent,
} from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { ActivityLogsService } from "../activity-logs.service";
import { ACTIVITY_LOG_ACTION_TYPES, ACTIVITY_LOG_RESOURCE_TYPES } from "../types";
import { buildActivityLogMetadata } from "../utils/build-activity-log-metadata";
import { buildCompletedUserContext } from "../utils/build-completed-user-context";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type CourseEventType =
  | CourseStartedEvent
  | UserCourseFinishedEvent
  | CreateCourseEvent
  | BulkUpdateCourseCategoryEvent
  | BulkUpdateCourseStatusEvent
  | UpdateCourseEvent
  | EnrollCourseEvent
  | DeleteCourseEvent;

const CourseActivityEvents = [
  CourseStartedEvent,
  UserCourseFinishedEvent,
  CreateCourseEvent,
  BulkUpdateCourseCategoryEvent,
  BulkUpdateCourseStatusEvent,
  UpdateCourseEvent,
  EnrollCourseEvent,
  DeleteCourseEvent,
] as const;

@Injectable()
@OutboxEventsHandler(...CourseActivityEvents)
export class CourseActivityHandler implements OutboxEventsHandlerOf<CourseEventType> {
  constructor(
    private readonly activityLogsService: ActivityLogsService,
    private readonly tenantRunner: TenantDbRunnerService,
  ) {}

  async handleOutboxEvent(event: CourseEventType) {
    if (event instanceof CourseStartedEvent) return await this.handleCourseStarted(event);
    if (event instanceof UserCourseFinishedEvent) return await this.handleUserCourseFinished(event);
    if (event instanceof CreateCourseEvent) return await this.handleCreateCourse(event);
    if (event instanceof BulkUpdateCourseCategoryEvent) {
      return await this.handleBulkUpdateCourseCategory(event);
    }
    if (event instanceof BulkUpdateCourseStatusEvent) {
      return await this.handleBulkUpdateCourseStatus(event);
    }
    if (event instanceof UpdateCourseEvent) return await this.handleUpdateCourse(event);
    if (event instanceof EnrollCourseEvent) return await this.handleEnrollCourse(event);
    if (event instanceof DeleteCourseEvent) return await this.handleDeleteCourse(event);
  }

  private async handleCreateCourse(event: CreateCourseEvent) {
    const context: Record<string, string> = {
      status: event.courseCreationData.createdCourse.status ?? "",
    };

    const metadata = buildActivityLogMetadata({
      previous: {},
      updated: event.courseCreationData.createdCourse,
      schema: "create",
      context,
    });

    await this.activityLogsService.recordActivity({
      actor: event.courseCreationData.actor,
      operation: ACTIVITY_LOG_ACTION_TYPES.CREATE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
      resourceId: event.courseCreationData.courseId,
      after: metadata.after,
      context: metadata.context ?? null,
    });
  }

  private async handleUpdateCourse(event: UpdateCourseEvent) {
    const { courseUpdateData } = event;

    const context: Record<string, string> = {
      status:
        courseUpdateData.updatedCourseData?.status ??
        courseUpdateData.previousCourseData?.status ??
        "",
    };

    const metadata = buildActivityLogMetadata({
      previous: courseUpdateData.previousCourseData,
      updated: courseUpdateData.updatedCourseData,
      context,
    });

    await this.activityLogsService.recordActivity({
      actor: courseUpdateData.actor,
      operation: ACTIVITY_LOG_ACTION_TYPES.UPDATE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
      resourceId: courseUpdateData.courseId,
      changedFields: metadata.changedFields,
      before: metadata.before,
      after: metadata.after,
      context: metadata.context ?? null,
    });
  }

  private async handleBulkUpdateCourseCategory(event: BulkUpdateCourseCategoryEvent) {
    const { actor, tenantId, categoryId, requestedCount, updatedCount, skippedCount, updates } =
      event.bulkUpdateCourseCategoryData;

    if (updatedCount === 0) return;

    await this.tenantRunner.runWithTenant(tenantId, async () => {
      await this.activityLogsService.recordActivity({
        actor,
        tenantId,
        operation: ACTIVITY_LOG_ACTION_TYPES.BULK_COURSE_CATEGORY_UPDATE,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
        resourceId: null,
        changedFields: ["categoryId"],
        before: {
          courseCategories: JSON.stringify(
            updates.map(({ courseId, previousCourseData }) => ({
              courseId,
              categoryId: previousCourseData?.categoryId ?? null,
            })),
          ),
        },
        after: {
          categoryId,
          courseCategories: JSON.stringify(
            updates.map(({ courseId, updatedCourseData }) => ({
              courseId,
              categoryId: updatedCourseData?.categoryId ?? null,
            })),
          ),
        },
        context: {
          categoryId,
          requestedCount: String(requestedCount),
          updatedCount: String(updatedCount),
          skippedCount: String(skippedCount),
          courseIds: JSON.stringify(updates.map(({ courseId }) => courseId)),
        },
      });
    });
  }

  private async handleBulkUpdateCourseStatus(event: BulkUpdateCourseStatusEvent) {
    const { actor, tenantId, status, requestedCount, updatedCount, skippedCount, updates } =
      event.bulkUpdateCourseStatusData;

    if (updatedCount === 0) return;

    await this.tenantRunner.runWithTenant(tenantId, async () => {
      await this.activityLogsService.recordActivity({
        actor,
        tenantId,
        operation: ACTIVITY_LOG_ACTION_TYPES.BULK_COURSE_STATUS_UPDATE,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
        resourceId: null,
        changedFields: ["status"],
        before: {
          courseStatuses: JSON.stringify(
            updates.map(({ courseId, previousCourseData }) => ({
              courseId,
              status: previousCourseData?.status ?? null,
            })),
          ),
        },
        after: {
          status,
          courseStatuses: JSON.stringify(
            updates.map(({ courseId, updatedCourseData }) => ({
              courseId,
              status: updatedCourseData?.status ?? null,
            })),
          ),
        },
        context: {
          status,
          requestedCount: String(requestedCount),
          updatedCount: String(updatedCount),
          skippedCount: String(skippedCount),
          courseIds: JSON.stringify(updates.map(({ courseId }) => courseId)),
        },
      });
    });
  }

  private async handleCourseStarted(event: CourseStartedEvent) {
    await this.activityLogsService.recordActivity({
      actor: event.courseStartedData.actor,
      operation: ACTIVITY_LOG_ACTION_TYPES.START_COURSE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
      resourceId: event.courseStartedData.courseId,
    });
  }

  private async handleUserCourseFinished(event: UserCourseFinishedEvent) {
    const { actor, courseId, userId } = event.courseFinishedData;

    await this.activityLogsService.recordActivity({
      actor,
      operation: ACTIVITY_LOG_ACTION_TYPES.COMPLETE_COURSE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
      resourceId: courseId,
      context: buildCompletedUserContext(userId, actor),
    });
  }

  private async handleEnrollCourse(event: EnrollCourseEvent) {
    await this.activityLogsService.recordActivity({
      actor: event.enrollmentData.actor,
      operation: ACTIVITY_LOG_ACTION_TYPES.ENROLL_COURSE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
      resourceId: event.enrollmentData.courseId,
      context:
        event.enrollmentData.userId !== event.enrollmentData.actor.userId
          ? { enrolledUserId: event.enrollmentData.userId }
          : null,
    });
  }

  private async handleDeleteCourse(event: DeleteCourseEvent) {
    const { actor, courses } = event.courseDeletionData;

    if (!courses.length) return;

    await this.activityLogsService.recordActivity({
      actor,
      tenantId: actor.tenantId,
      operation: ACTIVITY_LOG_ACTION_TYPES.DELETE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
      resourceId: courses.length === 1 ? courses[0].courseId : null,
      context:
        courses.length === 1
          ? { courseTitle: courses[0].courseTitle ?? "" }
          : {
              deletedCourseIds: JSON.stringify(courses.map(({ courseId }) => courseId)),
              deletedCourseTitles: JSON.stringify(
                courses.map(({ courseTitle }) => courseTitle ?? ""),
              ),
              deletedCount: String(courses.length),
            },
    });
  }
}
