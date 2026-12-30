import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  type OnModuleDestroy,
} from "@nestjs/common";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { SCORM_IMPORT_JOB_NAME } from "./scorm-queue.service";
import { ScormImportService } from "./services/scorm-import.service";

import type {
  AnyScormImportJobData,
  ScormImportJobFailure,
  ScormImportJobResult,
} from "./scorm.types";
import type { Job } from "bullmq";

@Injectable()
export class ScormImportWorker implements OnModuleDestroy {
  private readonly worker: FailureReportingWorker<AnyScormImportJobData, ScormImportJobResult>;

  constructor(
    private readonly queueService: QueueService,
    private readonly scormImportService: ScormImportService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {
    this.worker = new FailureReportingWorker<AnyScormImportJobData, ScormImportJobResult>(
      QUEUE_NAMES.SCORM_IMPORT,
      (job) => this.handleScormImport(job),
      {
        connection: this.queueService.getConnection(),
        concurrency: Number(process.env.SCORM_WORKER_CONCURRENCY || 1),
      },
    );
  }

  private async handleScormImport(job: Job<AnyScormImportJobData>): Promise<ScormImportJobResult> {
    if (job.name !== SCORM_IMPORT_JOB_NAME) {
      throw new InternalServerErrorException(`Unexpected SCORM import job name: ${job.name}`);
    }

    try {
      const data = await this.tenantDbRunnerService.runWithTenant(
        job.data.currentUser.tenantId,
        () => this.scormImportService.extractQueuedPackage(job.data),
      );

      return { success: true, data };
    } catch (error) {
      await this.tenantDbRunnerService.runWithTenant(job.data.currentUser.tenantId, () =>
        this.scormImportService.rollBackFailedImport(job.data),
      );

      if (error instanceof HttpException) return this.toFailureResult(error);

      throw error;
    }
  }

  private toFailureResult(error: HttpException): ScormImportJobFailure {
    return {
      success: false,
      statusCode: error.getStatus(),
      message: error.message,
      response: error.getResponse(),
    };
  }

  async onModuleDestroy() {
    await this.worker.close();
  }
}
