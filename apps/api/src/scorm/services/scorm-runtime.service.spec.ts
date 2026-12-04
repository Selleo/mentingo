import { Test } from "@nestjs/testing";
import { LESSON_TYPES, SCORM_STANDARD } from "@repo/shared";

import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { DB } from "src/storage/db/db.providers";
import { StudentLessonProgressService } from "src/studentLessonProgress/studentLessonProgress.service";

import { ScormContentService } from "../content/scorm-content.service";
import { ScormRepository } from "../repositories/scorm.repository";

import { ScormRuntimeService } from "./scorm-runtime.service";
import {
  FOREIGN_ATTEMPT_CONTEXTS,
  LEARNER,
  LEARNER_ATTEMPT_CONTEXT,
  LEARNER_COMMIT_BODY,
} from "./scorm-runtime.service.scenarios";

describe("ScormRuntimeService guards", () => {
  const scormRepository = {
    findLaunchableSco: jest.fn(),
    findAttemptContextForUpdate: jest.fn(),
    upsertRuntimeState: jest.fn(),
  };
  let scormRuntimeService: ScormRuntimeService;

  beforeEach(async () => {
    Object.values(scormRepository).forEach((repositoryMethod) => repositoryMethod.mockReset());

    const moduleRef = await Test.createTestingModule({
      providers: [
        ScormRuntimeService,
        { provide: DB, useValue: { transaction: (callback: () => unknown) => callback() } },
        { provide: ScormRepository, useValue: scormRepository },
        { provide: ScormContentService, useValue: {} },
        { provide: StudentLessonProgressService, useValue: {} },
        { provide: OutboxPublisher, useValue: {} },
      ],
    }).compile();

    scormRuntimeService = moduleRef.get(ScormRuntimeService);
  });

  const launch = () =>
    scormRuntimeService.launchRuntime({
      lessonId: "lesson",
      language: "en",
      currentUser: LEARNER,
    });

  it("rejects launching a lesson that is not a SCORM lesson", async () => {
    scormRepository.findLaunchableSco.mockResolvedValue({
      lessonType: LESSON_TYPES.CONTENT,
      standard: SCORM_STANDARD.SCORM_1_2,
    });

    await expect(launch()).rejects.toThrow("adminScorm.errors.runtime.launchNotFound");
  });

  it("rejects launching a package in an unsupported SCORM standard", async () => {
    scormRepository.findLaunchableSco.mockResolvedValue({
      lessonType: LESSON_TYPES.SCORM,
      standard: SCORM_STANDARD.SCORM_2004,
    });

    await expect(launch()).rejects.toThrow("adminScorm.errors.runtime.unsupportedStandard");
  });

  it.each(FOREIGN_ATTEMPT_CONTEXTS)(
    "rejects committing to an attempt that $reason",
    async ({ contextOverride }) => {
      scormRepository.findAttemptContextForUpdate.mockResolvedValue({
        ...LEARNER_ATTEMPT_CONTEXT,
        ...contextOverride,
      });

      await expect(
        scormRuntimeService.commitRuntime({
          body: LEARNER_COMMIT_BODY,
          currentUser: LEARNER,
          finish: false,
        }),
      ).rejects.toThrow("adminScorm.errors.runtime.invalidAttempt");
      expect(scormRepository.upsertRuntimeState).not.toHaveBeenCalled();
    },
  );
});
