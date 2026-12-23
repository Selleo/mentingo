import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";

import { LearningPathExportService } from "./services/learning-path-export.service";

import type { Job } from "bullmq";
import type { LearningPathExportJobData, LearningPathSyncJobData } from "src/queue/queue.types";

@Injectable()
export class LearningPathWorker implements OnModuleDestroy {
  private readonly logger = new Logger(LearningPathWorker.name);
  private readonly exportWorker: FailureReportingWorker<LearningPathExportJobData>;
  private readonly syncWorker: FailureReportingWorker<LearningPathSyncJobData>;

  constructor(
    private readonly queueService: QueueService,
    private readonly learningPathExportService: LearningPathExportService,
  ) {
    const connection = this.queueService.getConnection();

    this.exportWorker = new FailureReportingWorker(
      QUEUE_NAMES.LEARNING_PATH_EXPORT,
      async (job: Job<LearningPathExportJobData>) => {
        await this.learningPathExportService.transferFromLegacyExportJob(job.data);
      },
      {
        connection,
        concurrency: Number(process.env.WORKER_CONCURRENCY || 5),
      },
    );

    this.syncWorker = new FailureReportingWorker(
      QUEUE_NAMES.LEARNING_PATH_SYNC,
      async (job: Job<LearningPathSyncJobData>) => {
        await this.learningPathExportService.transferFromSyncJob(job.data);
      },
      {
        connection,
        concurrency: Number(process.env.WORKER_CONCURRENCY || 5),
      },
    );

    this.exportWorker.on("failed", (job, err) => {
      this.logger.error(`Learning path export job ${job?.id} failed: ${err.message}`);
    });

    this.syncWorker.on("failed", (job, err) => {
      this.logger.error(`Learning path sync job ${job?.id} failed: ${err.message}`);
    });
  }

  async onModuleDestroy() {
    await Promise.all([this.exportWorker.close(), this.syncWorker.close()]);
  }
}
