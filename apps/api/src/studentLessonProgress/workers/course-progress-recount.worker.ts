import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import {
  courseProgressRecountJobSchema,
  type CourseProgressRecountJob,
  type CourseProgressRecountJobData,
} from "src/studentLessonProgress/schemas/course-progress-recount-job.schema";
import { CourseProgressRecountService } from "src/studentLessonProgress/services/course-progress-recount.service";
import { COURSE_PROGRESS_RECOUNT_JOB_NAME } from "src/studentLessonProgress/studentLessonProgress.type";

/** Recounts learners' course progress after course content was removed. */
@Injectable()
export class CourseProgressRecountWorker implements OnModuleDestroy {
  private readonly logger = new Logger(CourseProgressRecountWorker.name);
  private readonly worker: FailureReportingWorker<CourseProgressRecountJobData>;

  constructor(
    queueService: QueueService,
    private readonly courseProgressRecountService: CourseProgressRecountService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {
    this.worker = new FailureReportingWorker<CourseProgressRecountJobData>(
      QUEUE_NAMES.COURSE_PROGRESS_RECOUNT,
      (job) => this.recountCourseProgress(job),
      { connection: queueService.getConnection() },
    );

    this.worker.on("failed", (job, error) => {
      this.logger.error(`Course progress recount job ${job?.id} failed: ${error.message}`);
    });
  }

  /** Narrows a failed run to the learners that failed, so a retry does not recount the rest. */
  async recountCourseProgress(job: CourseProgressRecountJob) {
    if (job.name !== COURSE_PROGRESS_RECOUNT_JOB_NAME)
      throw new Error(`Unexpected course progress recount job name: ${job.name}`);

    if (!Value.Check(courseProgressRecountJobSchema, job.data))
      throw new Error(`Invalid course progress recount job data in job ${job.id}`);

    const { tenantId, ...recountScope } = job.data;
    const failedStudentIds = await this.tenantDbRunnerService.runWithTenant(tenantId, () =>
      this.courseProgressRecountService.recountCourseProgress(recountScope),
    );

    if (failedStudentIds.length === 0) return;

    await job.updateData({ ...job.data, studentIds: failedStudentIds });

    throw new Error(
      `Course progress recount failed for ${failedStudentIds.length} learners of course ${recountScope.courseId}`,
    );
  }

  async onModuleDestroy() {
    await this.worker.close();
  }
}
