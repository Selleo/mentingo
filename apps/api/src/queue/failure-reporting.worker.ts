import { Worker, WorkerOptions } from "bullmq";

import { reportFailedJob } from "src/sentry/background-failure.reporter";

import type { Processor } from "bullmq";

/**
 * The worker every queue should use: it reports jobs to Sentry once their last attempt failed.
 * BullMQ also emits "failed" for attempts it will retry; only finished jobs carry `finishedOn`.
 */
export class FailureReportingWorker<JobData = any, JobResult = any> extends Worker<
  JobData,
  JobResult
> {
  constructor(
    queueName: string,
    processor: string | Processor<JobData, JobResult>,
    workerOptions: WorkerOptions,
  ) {
    super(queueName, processor, workerOptions);

    this.on("failed", (job, error) => {
      if (job?.finishedOn) reportFailedJob(queueName, job, error);
    });
  }
}
