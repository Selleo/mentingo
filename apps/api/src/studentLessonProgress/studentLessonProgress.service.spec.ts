import { ForbiddenException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { match } from "ts-pattern";

import { LocalizationService } from "src/localization/localization.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { DB } from "src/storage/db/db.providers";
import * as schema from "src/storage/schema";

import { LessonProgressAccessRepository } from "./repositories/lesson-progress-access.repository";
import { LessonProgressRepository } from "./repositories/lesson-progress.repository";
import { CourseCompletionService } from "./services/course-completion.service";
import { LessonProgressAccessService } from "./services/lesson-progress-access.service";
import { StudentLessonProgressService } from "./studentLessonProgress.service";
import {
  ENROLLED_LESSON_ACCESS,
  LEARNER,
  LESSON_PLACEMENT,
  PROGRESS_OPERATIONS,
  PUBLIC_PREVIEW_LESSON_ACCESS,
  REOPENED_LESSON_PROGRESS,
  REOPEN_REQUEST,
} from "./studentLessonProgress.service.scenarios";
import { COURSE_PROGRESS_RECOUNT_REASONS } from "./studentLessonProgress.type";

const createUnconnectedDatabase = () => drizzle(postgres({ max: 0 }), { schema });

describe("StudentLessonProgressService", () => {
  const openedTransaction = createUnconnectedDatabase();
  const callerTransaction = createUnconnectedDatabase();
  const db = { transaction: jest.fn() };
  const lessonProgressAccessRepository = {
    findLessonAccessDetails: jest.fn(),
    hasStudentModeForLessonCourse: jest.fn(),
    upsertCourseEnrollment: jest.fn(),
  };
  const courseCompletionService = {
    refreshChapterProgress: jest.fn(),
    refreshCourseCompletion: jest.fn(),
  };
  const outboxPublisher = { publish: jest.fn() };
  const mockDoubles = [
    db,
    lessonProgressAccessRepository,
    courseCompletionService,
    outboxPublisher,
  ].flatMap((double) => Object.values(double));

  let studentLessonProgressService: StudentLessonProgressService;
  let lessonProgressRepository: LessonProgressRepository;

  beforeEach(async () => {
    mockDoubles.forEach((mock) => mock.mockReset());
    db.transaction.mockImplementation((callback: (transaction: unknown) => unknown) =>
      callback(openedTransaction),
    );
    lessonProgressAccessRepository.findLessonAccessDetails.mockResolvedValue(
      ENROLLED_LESSON_ACCESS,
    );
    lessonProgressAccessRepository.hasStudentModeForLessonCourse.mockResolvedValue(false);

    const moduleRef = await Test.createTestingModule({
      providers: [
        StudentLessonProgressService,
        LessonProgressAccessService,
        LessonProgressRepository,
        { provide: DB, useValue: db },
        { provide: LessonProgressAccessRepository, useValue: lessonProgressAccessRepository },
        { provide: CourseCompletionService, useValue: courseCompletionService },
        { provide: LocalizationService, useValue: { getBaseLanguage: jest.fn() } },
        { provide: OutboxPublisher, useValue: outboxPublisher },
      ],
    }).compile();

    studentLessonProgressService = moduleRef.get(StudentLessonProgressService);
    lessonProgressRepository = moduleRef.get(LessonProgressRepository);
    jest.spyOn(lessonProgressRepository, "findLessonPlacement").mockResolvedValue(LESSON_PLACEMENT);
    jest
      .spyOn(lessonProgressRepository, "clearActiveLessonCompletion")
      .mockResolvedValue([REOPENED_LESSON_PROGRESS]);
  });

  const spyOnProgressWrites = () => [
    jest.spyOn(lessonProgressRepository, "clearActiveLessonCompletion"),
    jest.spyOn(lessonProgressRepository, "resetActiveLessonProgress"),
    jest.spyOn(lessonProgressRepository, "upsertLessonProgressAnswer"),
    jest.spyOn(lessonProgressRepository, "insertLessonProgressIfMissing"),
    jest.spyOn(lessonProgressRepository, "markActiveLessonProgressStarted"),
    jest.spyOn(lessonProgressRepository, "completeActiveLessonProgress"),
  ];

  it.each(Object.values(PROGRESS_OPERATIONS))(
    "rejects a public preview %s request before any progress or outbox write",
    async (operation) => {
      lessonProgressAccessRepository.findLessonAccessDetails.mockResolvedValue(
        PUBLIC_PREVIEW_LESSON_ACCESS,
      );
      const progressWriteSpies = spyOnProgressWrites();

      const progressRequest = match(operation)
        .with(PROGRESS_OPERATIONS.START, () =>
          studentLessonProgressService.markLessonAsStarted(
            REOPEN_REQUEST.id,
            REOPEN_REQUEST.studentId,
            REOPEN_REQUEST.userPermissions,
          ),
        )
        .with(PROGRESS_OPERATIONS.COMPLETE, () =>
          studentLessonProgressService.markLessonAsCompleted({
            ...REOPEN_REQUEST,
            language: SUPPORTED_LANGUAGES.EN,
          }),
        )
        .with(PROGRESS_OPERATIONS.REOPEN, () =>
          studentLessonProgressService.markLessonAsIncomplete(REOPEN_REQUEST),
        )
        .exhaustive();

      await expect(progressRequest).rejects.toBeInstanceOf(ForbiddenException);
      progressWriteSpies.forEach((writeSpy) => expect(writeSpy).not.toHaveBeenCalled());
      expect(outboxPublisher.publish).not.toHaveBeenCalled();
    },
  );

  it("reopens a lesson inside one transaction that also holds the change event", async () => {
    const outboxFailure = new Error("Outbox unavailable");
    outboxPublisher.publish.mockRejectedValue(outboxFailure);

    await expect(studentLessonProgressService.markLessonAsIncomplete(REOPEN_REQUEST)).rejects.toBe(
      outboxFailure,
    );

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(lessonProgressAccessRepository.findLessonAccessDetails).toHaveBeenCalledWith(
      "lesson",
      LEARNER.userId,
      openedTransaction,
    );
    expect(lessonProgressRepository.clearActiveLessonCompletion).toHaveBeenCalledWith(
      { lessonId: "lesson", studentId: LEARNER.userId },
      openedTransaction,
    );
    expect(courseCompletionService.refreshChapterProgress).toHaveBeenCalledWith({
      courseId: "course",
      chapterId: "chapter",
      studentId: LEARNER.userId,
      lessonCount: 1,
      actor: LEARNER,
      dbInstance: openedTransaction,
    });
    expect(courseCompletionService.refreshCourseCompletion).toHaveBeenCalledWith({
      courseId: "course",
      studentId: LEARNER.userId,
      actor: LEARNER,
      recountReason: COURSE_PROGRESS_RECOUNT_REASONS.LESSON_REOPENED,
      dbInstance: openedTransaction,
      language: undefined,
    });
    expect(outboxPublisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { userId: LEARNER.userId, lessonId: "lesson", courseId: "course", actor: LEARNER },
      }),
      openedTransaction,
    );
  });

  it("reuses the caller's transaction instead of opening a nested one", async () => {
    await studentLessonProgressService.markLessonAsIncomplete({
      ...REOPEN_REQUEST,
      dbInstance: callerTransaction,
    });

    expect(db.transaction).not.toHaveBeenCalled();
    expect(outboxPublisher.publish).toHaveBeenCalledWith(expect.anything(), callerTransaction);
  });
});
