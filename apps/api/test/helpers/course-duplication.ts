import { setTimeout as delay } from "node:timers/promises";

import type { TenantHttpClient } from "./course-sharing";
import type { UUIDType } from "src/common";
import type {
  CourseDuplicationJobStatusResponse,
  DuplicateCourseResponse,
} from "src/courses/schemas/courseDuplication.schema";

const DUPLICATION_JOB_TIMEOUT_MS = 15000;
const DUPLICATION_JOB_POLL_INTERVAL_MS = 100;
const FINISHED_JOB_STATES = ["completed", "failed"];

export async function requestCourseDuplication(
  http: TenantHttpClient,
  courseId: UUIDType,
): Promise<DuplicateCourseResponse> {
  const response = await http.post(`/api/course/${courseId}/duplicate`).expect(201);

  return response.body.data;
}

/**
 * Polls the job endpoint until the duplication worker finishes. Unlike `waitForOutbox`, it never
 * dispatches outbox events, so events the job published are still pending afterwards.
 */
export async function waitForCourseDuplicationJob(
  http: TenantHttpClient,
  jobId: string,
): Promise<CourseDuplicationJobStatusResponse> {
  const deadline = Date.now() + DUPLICATION_JOB_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const response = await http.get(`/api/course/duplication-jobs/${jobId}`).expect(200);
    const job: CourseDuplicationJobStatusResponse = response.body.data;
    if (FINISHED_JOB_STATES.includes(job.state)) return job;

    await delay(DUPLICATION_JOB_POLL_INTERVAL_MS);
  }

  throw new Error(`Course duplication job ${jobId} did not finish in time`);
}

/** Duplicates a course through the API and waits until its background copy finishes. */
export async function duplicateCourseAndWait(http: TenantHttpClient, courseId: UUIDType) {
  const duplication = await requestCourseDuplication(http, courseId);
  const job = await waitForCourseDuplicationJob(http, duplication.jobId);

  return { ...duplication, job };
}
