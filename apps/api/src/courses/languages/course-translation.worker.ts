import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { UnrecoverableError, type Job } from "bullmq";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CourseTranslationJobService } from "./course-translation-job.service";
import { COURSE_TRANSLATION_JOB, type CourseTranslationJob } from "./course-translation-job.types";

const PARALLEL_COURSES = 2;
const MAX_RETRY_DELAY_MS = 15 * 60 * 1000;

class TranslationRetryError extends Error {
  constructor(public readonly retryAfterMs = 0) {
    super("course_translation_retry");
  }
}

function providerRetryAfter(error: unknown): number {
  const inspected = new Set<object>();
  let current = error;
  while (current && typeof current === "object" && !inspected.has(current)) {
    inspected.add(current);
    if ("statusCode" in current && current.statusCode === 429 && "responseHeaders" in current) {
      const headers = current.responseHeaders;
      const value =
        headers && typeof headers === "object" && "retry-after" in headers
          ? headers["retry-after"]
          : undefined;
      if (typeof value !== "string" || !value.trim()) return 0;
      const seconds = Number(value);
      if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
      const date = Date.parse(value);
      return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
    }
    if ("lastError" in current && current.lastError) {
      current = current.lastError;
    } else {
      current = "cause" in current ? current.cause : undefined;
    }
  }
  return 0;
}

@Injectable()
export class CourseTranslationWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CourseTranslationWorker.name);
  private readonly worker: FailureReportingWorker<CourseTranslationJob>;

  constructor(
    private readonly queueService: QueueService,
    private readonly courseTranslationJobService: CourseTranslationJobService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {
    this.worker = new FailureReportingWorker<CourseTranslationJob>(
      QUEUE_NAMES.COURSE_TRANSLATION,
      (job) => this.process(job),
      {
        connection: this.queueService.getConnection(),
        concurrency: PARALLEL_COURSES,
        autorun: false,
        settings: {
          backoffStrategy: (attemptsMade, _type, error) =>
            Math.max(
              2000 * 2 ** (attemptsMade - 1),
              error instanceof TranslationRetryError ? error.retryAfterMs : 0,
            ),
        },
      },
    );
    this.worker.on("failed", (job) => {
      if (!job) return;
      void this.recordFailure(job).catch(() =>
        this.logger.error("Could not save translation job status"),
      );
    });
    this.worker.on("error", () => this.logger.error("Course translation queue error"));
  }

  async onApplicationBootstrap() {
    await this.queueService
      .getQueue(QUEUE_NAMES.COURSE_TRANSLATION)
      .setGlobalConcurrency(PARALLEL_COURSES);
    void this.worker.run().catch(() => this.logger.error("Course translation worker stopped"));
  }

  async onModuleDestroy() {
    await this.worker.close();
  }

  private async process(job: Job<CourseTranslationJob>) {
    if (job.name !== COURSE_TRANSLATION_JOB)
      throw new UnrecoverableError("course_translation_invalid_job");
    try {
      await this.tenantDbRunnerService.runWithTenant(job.data.tenantId, () =>
        this.courseTranslationJobService.run(job.data),
      );
    } catch (error) {
      const retryAfterMs = providerRetryAfter(error);
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException ||
        error instanceof NotFoundException ||
        retryAfterMs > MAX_RETRY_DELAY_MS
      ) {
        throw new UnrecoverableError("course_translation_failed");
      }
      throw new TranslationRetryError(retryAfterMs);
    }
  }

  private async recordFailure(job: Job<CourseTranslationJob>) {
    if ((await job.getState()) !== "failed") return;
    await this.tenantDbRunnerService.runWithTenant(job.data.tenantId, () =>
      this.courseTranslationJobService.fail(job.data),
    );
  }
}
