import { Test } from "@nestjs/testing";
import { COURSE_STATUSES, LESSON_TYPES, PERMISSIONS, SUPPORTED_LANGUAGES } from "@repo/shared";

import { LocalizationService } from "src/localization/localization.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { DB } from "src/storage/db/db.providers";
import { LessonProgressAccessRepository } from "src/studentLessonProgress/repositories/lesson-progress-access.repository";
import { LessonProgressRepository } from "src/studentLessonProgress/repositories/lesson-progress.repository";
import { CourseCompletionService } from "src/studentLessonProgress/services/course-completion.service";
import { LessonProgressAccessService } from "src/studentLessonProgress/services/lesson-progress-access.service";
import { StudentLessonProgressService } from "src/studentLessonProgress/studentLessonProgress.service";

import { AiService } from "./ai.service";

import type { CurrentUserType } from "src/common/types/current-user.type";

jest.mock("@langfuse/tracing", () => ({
  observe: (fn: () => unknown) => fn,
  propagateAttributes: (_attributes: unknown, fn: () => unknown) => fn(),
  updateActiveObservation: jest.fn(),
}));

describe("author preview Check", () => {
  it.each([
    { status: COURSE_STATUSES.PUBLISHED, enrolled: false },
    { status: COURSE_STATUSES.PUBLISHED, enrolled: true },
    { status: COURSE_STATUSES.DRAFT, enrolled: false },
    { status: COURSE_STATUSES.DRAFT, enrolled: true },
  ])(
    "returns feedback without updating progress for $status / enrolled=$enrolled",
    async ({ status, enrolled }) => {
      const permissions = [
        PERMISSIONS.AI_USE,
        PERMISSIONS.COURSE_UPDATE_OWN,
        PERMISSIONS.LEARNING_MODE_USE,
        PERMISSIONS.LEARNING_PROGRESS_UPDATE,
      ];
      const user = { userId: "author", tenantId: "tenant", permissions } as CurrentUserType;
      const progressDb = { insert: jest.fn(), update: jest.fn(), transaction: jest.fn() };
      const outboxPublisher = { publish: jest.fn() };
      const moduleRef = await Test.createTestingModule({
        providers: [
          StudentLessonProgressService,
          LessonProgressAccessService,
          LessonProgressAccessRepository,
          LessonProgressRepository,
          { provide: DB, useValue: progressDb },
          { provide: CourseCompletionService, useValue: {} },
          { provide: LocalizationService, useValue: {} },
          { provide: OutboxPublisher, useValue: outboxPublisher },
        ],
      }).compile();
      const progress = moduleRef.get(StudentLessonProgressService);
      // Stub persistence reads and inactive Learn mode; keep the progress permission guard real.
      const lessonProgressAccessRepository = moduleRef.get(LessonProgressAccessRepository);
      jest.spyOn(lessonProgressAccessRepository, "findLessonAccessDetails").mockResolvedValue({
        courseStatus: status,
        isCourseAuthor: true,
        isInLearnerVersion: true,
        isAssigned: enrolled,
        isFreemium: false,
        isPublicCoursePreview: status === COURSE_STATUSES.PUBLISHED && !enrolled,
        attempts: 0,
        lessonIsCompleted: false,
        lessonType: LESSON_TYPES.AI_MENTOR,
        chapterId: "chapter",
        courseId: "course",
      });
      jest
        .spyOn(lessonProgressAccessRepository, "hasStudentModeForLessonCourse")
        .mockResolvedValue(false);
      const markCompleted = jest.spyOn(progress, "markLessonAsCompleted");
      const result = {
        passed: true,
        score: 1,
        maxScore: 1,
        percentage: 100,
        criteria: [],
        blockingErrors: [],
      };
      const rubric = { configurationId: "judge" };
      const judgeService = {
        evaluate: jest.fn().mockResolvedValue({ data: result, rubric }),
        persistJudgement: jest.fn(),
      };
      const service = Object.assign(Object.create(AiService.prototype), {
        aiRepository: {
          findThread: jest.fn().mockResolvedValue({
            id: "thread",
            userId: user.userId,
            userLanguage: SUPPORTED_LANGUAGES.EN,
            learningStateId: "learning-state",
          }),
          findLessonIdByThreadId: jest
            .fn()
            .mockResolvedValue({ lessonId: "lesson", courseId: "course" }),
        },
        judgeService,
        permissionsService: { getUserAccess: jest.fn().mockResolvedValue({ permissions }) },
        courseRepetitionService: {
          lock: jest.fn(),
          resolveWritableState: jest.fn().mockResolvedValue("learning-state"),
        },
        studentLessonProgressService: progress,
        db: { transaction: (run: (tx: unknown) => Promise<unknown>) => run({}) },
      }) as AiService;

      await expect(
        service.runJudge({ threadId: "thread", userId: user.userId }, user),
      ).resolves.toEqual({ data: result });
      expect(judgeService.evaluate).toHaveBeenCalledWith(
        { threadId: "thread", userId: user.userId },
        expect.objectContaining({ userId: user.userId }),
      );
      expect(judgeService.persistJudgement).toHaveBeenCalledWith(
        "thread",
        SUPPORTED_LANGUAGES.EN,
        rubric,
        result,
      );
      expect(markCompleted).toHaveBeenCalledTimes(1);
      await expect(markCompleted.mock.results[0]?.value).resolves.toEqual({ messageKey: null });
      expect(progressDb.insert).not.toHaveBeenCalled();
      expect(progressDb.update).not.toHaveBeenCalled();
      expect(progressDb.transaction).not.toHaveBeenCalled();
      expect(outboxPublisher.publish).not.toHaveBeenCalled();
    },
  );
});
