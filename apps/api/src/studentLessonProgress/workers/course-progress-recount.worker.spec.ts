import { Test } from "@nestjs/testing";

import { QueueService } from "src/queue";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { CourseProgressRecountService } from "src/studentLessonProgress/services/course-progress-recount.service";
import { COURSE_PROGRESS_RECOUNT_JOB_NAME } from "src/studentLessonProgress/studentLessonProgress.type";

import { CourseProgressRecountWorker } from "./course-progress-recount.worker";
import { RECOUNT_JOB_DATA, RECOUNT_LEARNER_IDS } from "./course-progress-recount.worker.scenarios";

import type { CourseProgressRecountJobData } from "src/studentLessonProgress/schemas/course-progress-recount-job.schema";

jest.mock("bullmq", () => ({
  Worker: jest.fn().mockImplementation(() => ({ on: jest.fn(), close: jest.fn() })),
}));

describe("CourseProgressRecountWorker", () => {
  const courseProgressRecountService = { recountCourseProgress: jest.fn() };
  const updateData = jest.fn();
  let courseProgressRecountWorker: CourseProgressRecountWorker;

  beforeEach(async () => {
    courseProgressRecountService.recountCourseProgress.mockReset();
    updateData.mockReset();

    const moduleRef = await Test.createTestingModule({
      providers: [
        CourseProgressRecountWorker,
        { provide: QueueService, useValue: { getConnection: jest.fn() } },
        { provide: CourseProgressRecountService, useValue: courseProgressRecountService },
        {
          provide: TenantDbRunnerService,
          useValue: { runWithTenant: (_tenantId: string, callback: () => unknown) => callback() },
        },
      ],
    }).compile();

    courseProgressRecountWorker = moduleRef.get(CourseProgressRecountWorker);
  });

  const arrangeJob = (data: CourseProgressRecountJobData) => ({
    id: "job",
    name: COURSE_PROGRESS_RECOUNT_JOB_NAME,
    data,
    updateData,
  });

  it("keeps only the failed learners on the job so its retry recounts just them", async () => {
    courseProgressRecountService.recountCourseProgress.mockResolvedValue([
      RECOUNT_LEARNER_IDS.FAILING,
    ]);

    await expect(
      courseProgressRecountWorker.recountCourseProgress(arrangeJob(RECOUNT_JOB_DATA)),
    ).rejects.toThrow("Course progress recount failed for 1 learners");

    expect(updateData).toHaveBeenCalledWith({
      ...RECOUNT_JOB_DATA,
      studentIds: [RECOUNT_LEARNER_IDS.FAILING],
    });
  });

  it("completes the job when every learner was recounted", async () => {
    courseProgressRecountService.recountCourseProgress.mockResolvedValue([]);

    await courseProgressRecountWorker.recountCourseProgress(arrangeJob(RECOUNT_JOB_DATA));

    expect(courseProgressRecountService.recountCourseProgress).toHaveBeenCalledWith({
      courseId: RECOUNT_JOB_DATA.courseId,
      chapterId: RECOUNT_JOB_DATA.chapterId,
      actorId: RECOUNT_JOB_DATA.actorId,
    });
    expect(updateData).not.toHaveBeenCalled();
  });

  it("rejects job data that is not a recount request", async () => {
    await expect(
      courseProgressRecountWorker.recountCourseProgress(
        arrangeJob({ ...RECOUNT_JOB_DATA, courseId: "not-a-uuid" }),
      ),
    ).rejects.toThrow("Invalid course progress recount job data");

    expect(courseProgressRecountService.recountCourseProgress).not.toHaveBeenCalled();
  });
});
