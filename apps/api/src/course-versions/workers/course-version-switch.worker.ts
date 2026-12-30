import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CourseVersionForcedSwitchService } from "../course-version-forced-switch.service";
import { COURSE_VERSION_SWITCH_JOB_NAME } from "../course-version.constants";
import {
  courseVersionSwitchJobSchema,
  type CourseVersionSwitchJob,
  type CourseVersionSwitchJobData,
} from "../schemas/course-version-switch-job.schema";

/** Moves the learners named by a forced switch to the course version the administrator approved. */
@Injectable()
export class CourseVersionSwitchWorker implements OnModuleDestroy {
  private readonly logger = new Logger(CourseVersionSwitchWorker.name);
  private readonly worker: FailureReportingWorker<CourseVersionSwitchJobData>;

  constructor(
    queueService: QueueService,
    private readonly courseVersionForcedSwitchService: CourseVersionForcedSwitchService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {
    this.worker = new FailureReportingWorker<CourseVersionSwitchJobData>(
      QUEUE_NAMES.COURSE_VERSION_SWITCH,
      (job) => this.switchLearnersOfJob(job),
      { connection: queueService.getConnection() },
    );

    this.worker.on("failed", (job, error) => {
      this.logger.error(`Course version switch job ${job?.id} failed: ${error.message}`);
    });
  }

  /** Narrows a failed run to the learners that failed, so a retry does not switch the rest. */
  async switchLearnersOfJob(job: CourseVersionSwitchJob) {
    if (job.name !== COURSE_VERSION_SWITCH_JOB_NAME)
      throw new Error(`Unexpected course version switch job name: ${job.name}`);

    if (!Value.Check(courseVersionSwitchJobSchema, job.data))
      throw new Error(`Invalid course version switch job data in job ${job.id}`);

    const { tenantId, courseId, courseVersionId, actorId, studentIds } = job.data;
    const failedStudentIds = await this.tenantDbRunnerService.runWithTenant(tenantId, () =>
      this.courseVersionForcedSwitchService.switchLearners({
        courseId,
        courseVersionId,
        actorId,
        studentIds,
      }),
    );

    if (failedStudentIds.length === 0) return;

    await job.updateData({ ...job.data, studentIds: failedStudentIds });

    throw new Error(
      `Course version switch failed for ${failedStudentIds.length} learners of course ${courseId}`,
    );
  }

  async onModuleDestroy() {
    await this.worker.close();
  }
}
