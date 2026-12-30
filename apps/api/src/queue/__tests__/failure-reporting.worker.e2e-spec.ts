import { inspect } from "node:util";

import * as Sentry from "@sentry/node";
import { Queue, UnrecoverableError } from "bullmq";

import { buildRedisConnection } from "src/common/configuration/redis";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";

import { TEST_REDIS_URL } from "../../../test/test-database";

import {
  JOB_NAME,
  PRIVATE_ERROR_MESSAGE,
  PRIVATE_JOB_DATA,
  PRIVATE_QUEUE_NAME,
  PUBLIC_QUEUE_NAME,
  QUEUE_PREFIX,
  TOTAL_ATTEMPTS,
} from "./failure-reporting.worker.scenarios";

import type { Processor } from "bullmq";

jest.mock("@sentry/node", () => ({ captureException: jest.fn() }));

const captureException = jest.mocked(Sentry.captureException);

describe("FailureReportingWorker (e2e)", () => {
  const connection = buildRedisConnection({ REDIS_URL: TEST_REDIS_URL });
  let queue: Queue;
  let worker: FailureReportingWorker;

  /** Adds one job and returns how many reports existed after each of its failed attempts. */
  const countReportsAfterEachFailure = async (
    queueName: string,
    processor: Processor,
    expectedFailures: number,
  ) => {
    queue = new Queue(queueName, { connection, prefix: QUEUE_PREFIX });
    worker = new FailureReportingWorker(queueName, processor, { connection, prefix: QUEUE_PREFIX });
    const reportCounts: number[] = [];
    const allFailures = new Promise<void>((resolve) => {
      worker.on("failed", () => {
        reportCounts.push(captureException.mock.calls.length);
        if (reportCounts.length === expectedFailures) resolve();
      });
    });

    await queue.add(JOB_NAME, PRIVATE_JOB_DATA, { attempts: TOTAL_ATTEMPTS });
    await allFailures;

    return reportCounts;
  };

  beforeEach(() => {
    captureException.mockReset();
  });

  afterEach(async () => {
    await worker.close();
    await queue.obliterate({ force: true });
    await queue.close();
  });

  it("reports a retried job once, after its last attempt", async () => {
    const error = new Error("Calendar provider unavailable");

    const reportCounts = await countReportsAfterEachFailure(
      PUBLIC_QUEUE_NAME,
      () => Promise.reject(error),
      TOTAL_ATTEMPTS,
    );

    expect(reportCounts).toEqual([0, 1]);
    expect(captureException).toHaveBeenCalledWith(
      error,
      expect.objectContaining({
        tags: { queue: PUBLIC_QUEUE_NAME, job: JOB_NAME, tenantId: PRIVATE_JOB_DATA.tenantId },
        extra: expect.objectContaining({ attemptsMade: TOTAL_ATTEMPTS }),
      }),
    );
  });

  it("reports a job that must not be retried after its first attempt", async () => {
    const reportCounts = await countReportsAfterEachFailure(
      PUBLIC_QUEUE_NAME,
      () => Promise.reject(new UnrecoverableError("Invalid job")),
      1,
    );

    expect(reportCounts).toEqual([1]);
  });

  it("keeps the error message and job data of a private queue out of the report", async () => {
    await countReportsAfterEachFailure(
      PRIVATE_QUEUE_NAME,
      () => Promise.reject(new TypeError(PRIVATE_ERROR_MESSAGE)),
      TOTAL_ATTEMPTS,
    );

    expect(captureException).toHaveBeenCalledTimes(1);
    const report = inspect(captureException.mock.calls, { depth: null, showHidden: true });
    expect(report).toContain("TypeError");
    expect(report).not.toContain(PRIVATE_ERROR_MESSAGE);
    expect(report).not.toContain(PRIVATE_JOB_DATA.recipient);
  });
});
