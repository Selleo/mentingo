import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";

import { hasPermission } from "src/common/permissions/permission.utils";
import { CourseVersionSwitchRequestedEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { LessonProgressAccessService } from "src/studentLessonProgress/services/lesson-progress-access.service";

import { CourseVersionRunRepository } from "./course-version-run.repository";
import { CourseVersionSwitchService } from "./course-version-switch.service";
import {
  COURSE_VERSION_SWITCH_JOB_NAME,
  LEARNER_NO_LONGER_SWITCHABLE_ERRORS,
} from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";

import type { NewestVersionComparisons } from "./course-version.types";
import type { CourseVersionSwitchJobData } from "./schemas/course-version-switch-job.schema";
import type {
  ForceCourseVersionSwitchBody,
  ForcedCourseVersionSwitch,
} from "./schemas/course-version.schema";
import type { UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CourseVersionSwitchRequestedData } from "src/events";

/** Moves learners in progress to a course's newest version on an administrator's request. */
@Injectable()
export class CourseVersionForcedSwitchService {
  private readonly logger = new Logger(CourseVersionForcedSwitchService.name);

  constructor(
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly courseVersionRunRepository: CourseVersionRunRepository,
    private readonly courseVersionSwitchService: CourseVersionSwitchService,
    private readonly lessonProgressAccessService: LessonProgressAccessService,
    private readonly queueService: QueueService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  /**
   * Administrators only: authors publish versions but do not move other people's learners.
   * Selects the learners still in progress on an older version (all of them, or the given ones)
   * and requests their switch. Learners who completed keep their completion and are not moved.
   */
  async requestForcedSwitch(
    courseId: UUIDType,
    body: ForceCourseVersionSwitchBody,
    actor: CurrentUserType,
  ): Promise<ForcedCourseVersionSwitch> {
    const course = await this.courseVersionRepository.findCourseVersioningSubject(courseId);
    if (!course) throw new NotFoundException("courseVersion.errors.courseNotFound");
    if (!hasPermission(actor.permissions, PERMISSIONS.COURSE_UPDATE)) {
      throw new ForbiddenException("courseVersion.errors.manageAccessRequired");
    }

    const newestVersion = await this.courseVersionRepository.findLatestPublishedVersion(courseId);
    if (!newestVersion) throw new NotFoundException("courseVersion.errors.courseNotFound");

    const studentIds = await this.courseVersionRunRepository.findLearnersInProgressOnOlderVersions({
      courseId,
      newestVersionId: newestVersion.id,
      studentIds: body.studentIds,
    });

    if (studentIds.length) {
      await this.tenantDbRunnerService.transactionWithHandle((transaction) =>
        this.outboxPublisher.publish(
          new CourseVersionSwitchRequestedEvent({
            courseId,
            courseVersionId: newestVersion.id,
            actor,
            studentIds,
          }),
          transaction,
        ),
      );
    }

    return { courseVersionId: newestVersion.id, queuedLearnerCount: studentIds.length };
  }

  /** Queues the switch; a retried outbox delivery reuses the job of the same event. */
  async queueForcedSwitch(
    { courseId, courseVersionId, actor, studentIds }: CourseVersionSwitchRequestedData,
    { tenantId, eventId }: { tenantId: UUIDType; eventId: string },
  ) {
    await this.queueService.enqueue<CourseVersionSwitchJobData>(
      QUEUE_NAMES.COURSE_VERSION_SWITCH,
      COURSE_VERSION_SWITCH_JOB_NAME,
      { tenantId, courseId, courseVersionId, actorId: actor.userId, studentIds },
      {
        jobId: eventId,
        attempts: 5,
        backoff: { type: "exponential", delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }

  /**
   * Switches each learner to the version the administrator approved, in its own transaction.
   * Learners who completed (also meanwhile), left the course, have no open run or are already on
   * that version or a newer one, and learners of a deleted course, are skipped; the learners whose
   * switch failed are returned so only they are retried.
   */
  async switchLearners({
    courseId,
    courseVersionId,
    actorId,
    studentIds,
  }: Omit<CourseVersionSwitchJobData, "tenantId">) {
    const administrator = await this.findAdministratorActor(actorId);
    const failedStudentIds: UUIDType[] = [];
    const comparisons: NewestVersionComparisons = new Map();

    for (const studentId of studentIds) {
      try {
        const actor =
          administrator ??
          (await this.lessonProgressAccessService.resolveProgressActor(studentId, undefined));

        await this.courseVersionSwitchService.forceSwitchToVersion(courseId, studentId, actor, {
          actorId,
          targetVersionId: courseVersionId,
          comparisons,
        });
      } catch (error) {
        if (this.isLearnerNoLongerSwitchable(error)) {
          this.logger.log(
            `Forced course version switch skipped learner ${studentId} in course ${courseId}: ${error.message}`,
          );
          continue;
        }

        this.logger.error(
          `Forced course version switch failed for learner ${studentId} in course ${courseId}`,
          error instanceof Error ? error.stack : String(error),
        );
        failedStudentIds.push(studentId);
      }
    }

    return failedStudentIds;
  }

  /**
   * Conflicts and refused access do not go away on retry, nor do learners who left, were removed,
   * already moved, or whose course is gone.
   */
  private isLearnerNoLongerSwitchable(error: unknown): error is HttpException {
    if (error instanceof ConflictException || error instanceof ForbiddenException) return true;

    return (
      error instanceof HttpException &&
      LEARNER_NO_LONGER_SWITCHABLE_ERRORS.some((errorKey) => errorKey === error.message)
    );
  }

  private async findAdministratorActor(actorId: UUIDType): Promise<ActorUserType | undefined> {
    try {
      return await this.lessonProgressAccessService.resolveProgressActor(actorId, undefined);
    } catch (error) {
      if (error instanceof NotFoundException) return undefined;
      throw error;
    }
  }
}
