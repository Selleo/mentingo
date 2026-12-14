import { ConflictException } from "@nestjs/common";
import { COURSE_VERSION_STATUSES } from "@repo/shared";

import { COURSE_CONTENT_WRITE_BLOCKERS } from "./course-version.constants";
import { CourseVersionService } from "./course-version.service";

import type { CourseVersionSummary } from "./course-version.types";

const COURSE_ID = "course-id";
const PUBLISHED_VERSION: CourseVersionSummary = {
  id: "published-version-id",
  courseId: COURSE_ID,
  status: COURSE_VERSION_STATUSES.PUBLISHED,
  major: 1,
};
const DRAFT_VERSION: CourseVersionSummary = {
  id: "draft-version-id",
  courseId: COURSE_ID,
  status: COURSE_VERSION_STATUSES.DRAFT,
  major: null,
};

const createService = ({
  lessonVersion,
  learnersStarted,
}: {
  lessonVersion: CourseVersionSummary;
  learnersStarted: boolean;
}) => {
  const steps: string[] = [];
  const courseVersionRepository = {
    findVersionOfLesson: jest.fn().mockResolvedValue(lessonVersion),
    findDraftVersionId: jest.fn().mockResolvedValue(null),
    findLatestPublishedVersionId: jest.fn().mockResolvedValue(PUBLISHED_VERSION.id),
    lockCourseLearningWrites: jest.fn(async () => {
      steps.push("lock");
    }),
    hasStartedLearnerRuns: jest.fn(async () => {
      steps.push("startedCheck");
      return learnersStarted;
    }),
  };
  const settingsService = {
    getGlobalSettings: jest.fn().mockResolvedValue({ courseVersioningEnabled: true }),
  };
  const tenantDbRunnerService = {
    transaction: jest.fn(async (callback: () => Promise<unknown>) => {
      steps.push("transaction");
      return callback();
    }),
  };
  const service = new CourseVersionService(
    courseVersionRepository as never,
    settingsService as never,
    tenantDbRunnerService as never,
  );

  return { service, steps, courseVersionRepository };
};

describe("CourseVersionService.runContentWrite", () => {
  it("holds learners' progress writes before checking whether they started the version", async () => {
    const { service, steps } = createService({
      lessonVersion: PUBLISHED_VERSION,
      learnersStarted: false,
    });

    await service.runContentWrite({ lessonId: "lesson-id" }, async () => {
      steps.push("write");
    });

    expect(steps).toEqual(["transaction", "lock", "startedCheck", "write"]);
  });

  it("refuses an in-place write once a learner has started the version", async () => {
    const { service } = createService({ lessonVersion: PUBLISHED_VERSION, learnersStarted: true });
    const write = jest.fn();

    await expect(service.runContentWrite({ lessonId: "lesson-id" }, write)).rejects.toEqual(
      new ConflictException(COURSE_CONTENT_WRITE_BLOCKERS.DRAFT_REQUIRED),
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("writes to a draft without holding learners back", async () => {
    const { service, courseVersionRepository } = createService({
      lessonVersion: DRAFT_VERSION,
      learnersStarted: true,
    });

    await expect(
      service.runContentWrite({ lessonId: "lesson-id" }, async () => "written"),
    ).resolves.toBe("written");
    expect(courseVersionRepository.lockCourseLearningWrites).not.toHaveBeenCalled();
  });
});
