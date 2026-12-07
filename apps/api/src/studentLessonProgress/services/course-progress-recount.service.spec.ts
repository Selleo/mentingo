import { NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { LocalizationService } from "src/localization/localization.service";
import { QueueService } from "src/queue";
import { DB } from "src/storage/db/db.providers";
import { CourseProgressRepository } from "src/studentLessonProgress/repositories/course-progress.repository";
import { LessonProgressRepository } from "src/studentLessonProgress/repositories/lesson-progress.repository";
import { COURSE_PROGRESS_RECOUNT_PAGE_SIZE } from "src/studentLessonProgress/studentLessonProgress.type";

import { CourseCompletionService } from "./course-completion.service";
import { CourseProgressRecountService } from "./course-progress-recount.service";
import {
  CONTENT_REMOVER,
  CONTENT_REMOVER_ID,
  LEARNER,
  LEARNER_IDS,
  RECOUNTED_COURSE_ID,
  RECOUNTED_COURSE_LANGUAGE,
  REMOVED_CHAPTER_ID,
} from "./course-progress-recount.service.scenarios";
import { LessonProgressAccessService } from "./lesson-progress-access.service";

describe("CourseProgressRecountService", () => {
  const db = { transaction: jest.fn() };
  const courseProgressRepository = {
    findChapterLessonCount: jest.fn(),
    findEnrolledStudentIdsWithChapterProgress: jest.fn(),
    findEnrolledStudentIdsWithFinishedChapters: jest.fn(),
    findLatestAnsweredLanguage: jest.fn(),
  };
  const courseCompletionService = {
    refreshChapterProgress: jest.fn(),
    refreshCourseCompletion: jest.fn(),
  };
  const lessonProgressAccessService = { resolveProgressActor: jest.fn() };
  const localizationService = { getBaseLanguage: jest.fn() };
  const mockDoubles = [
    db,
    courseProgressRepository,
    courseCompletionService,
    lessonProgressAccessService,
    localizationService,
  ].flatMap((double) => Object.values(double));

  let courseProgressRecountService: CourseProgressRecountService;

  beforeEach(async () => {
    mockDoubles.forEach((mock) => mock.mockReset());
    db.transaction.mockImplementation((callback: (transaction: unknown) => unknown) =>
      callback(db),
    );
    lessonProgressAccessService.resolveProgressActor.mockResolvedValue(CONTENT_REMOVER);
    localizationService.getBaseLanguage.mockResolvedValue({
      language: RECOUNTED_COURSE_LANGUAGE,
    });
    courseProgressRepository.findEnrolledStudentIdsWithFinishedChapters.mockResolvedValue([]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        CourseProgressRecountService,
        LessonProgressRepository,
        { provide: DB, useValue: db },
        { provide: CourseProgressRepository, useValue: courseProgressRepository },
        { provide: CourseCompletionService, useValue: courseCompletionService },
        { provide: LessonProgressAccessService, useValue: lessonProgressAccessService },
        { provide: QueueService, useValue: {} },
        { provide: LocalizationService, useValue: localizationService },
      ],
    }).compile();

    courseProgressRecountService = moduleRef.get(CourseProgressRecountService);
  });

  const recountedLearnerIds = () =>
    courseCompletionService.refreshCourseCompletion.mock.calls.map(([{ studentId }]) => studentId);

  it("keeps recounting the other learners when one learner's recount fails", async () => {
    courseProgressRepository.findEnrolledStudentIdsWithFinishedChapters.mockResolvedValueOnce(
      Object.values(LEARNER_IDS),
    );
    courseCompletionService.refreshCourseCompletion.mockImplementation(async ({ studentId }) => {
      if (studentId === LEARNER_IDS.FAILING) throw new Error("Certificate service unavailable");
    });

    const failedStudentIds = await courseProgressRecountService.recountCourseProgress({
      courseId: RECOUNTED_COURSE_ID,
      chapterId: null,
      actorId: CONTENT_REMOVER_ID,
    });

    expect(failedStudentIds).toEqual([LEARNER_IDS.FAILING]);
    expect(recountedLearnerIds()).toEqual(Object.values(LEARNER_IDS));
  });

  it("recounts only the given learners when retrying failed ones", async () => {
    const failedStudentIds = await courseProgressRecountService.recountCourseProgress({
      courseId: RECOUNTED_COURSE_ID,
      chapterId: null,
      actorId: CONTENT_REMOVER_ID,
      studentIds: [LEARNER_IDS.FAILING],
    });

    expect(failedStudentIds).toEqual([]);
    expect(recountedLearnerIds()).toEqual([LEARNER_IDS.FAILING]);
    expect(
      courseProgressRepository.findEnrolledStudentIdsWithFinishedChapters,
    ).not.toHaveBeenCalled();
  });

  it("continues with the next page of learners after a full page", async () => {
    const fullPage = Array.from(
      { length: COURSE_PROGRESS_RECOUNT_PAGE_SIZE },
      () => LEARNER_IDS.FIRST,
    );
    courseProgressRepository.findEnrolledStudentIdsWithFinishedChapters
      .mockResolvedValueOnce(fullPage)
      .mockResolvedValueOnce([LEARNER_IDS.LAST]);

    await courseProgressRecountService.recountCourseProgress({
      courseId: RECOUNTED_COURSE_ID,
      chapterId: null,
      actorId: CONTENT_REMOVER_ID,
    });

    expect(
      courseProgressRepository.findEnrolledStudentIdsWithFinishedChapters,
    ).toHaveBeenLastCalledWith(RECOUNTED_COURSE_ID, {
      afterStudentId: LEARNER_IDS.FIRST,
      limit: COURSE_PROGRESS_RECOUNT_PAGE_SIZE,
    });
    expect(recountedLearnerIds()).toHaveLength(COURSE_PROGRESS_RECOUNT_PAGE_SIZE + 1);
  });

  it("skips a lesson removal recount when its chapter was removed as well", async () => {
    courseProgressRepository.findChapterLessonCount.mockResolvedValue(undefined);

    const failedStudentIds = await courseProgressRecountService.recountCourseProgress({
      courseId: RECOUNTED_COURSE_ID,
      chapterId: REMOVED_CHAPTER_ID,
      actorId: CONTENT_REMOVER_ID,
    });

    expect(failedStudentIds).toEqual([]);
    expect(
      courseProgressRepository.findEnrolledStudentIdsWithChapterProgress,
    ).not.toHaveBeenCalled();
    expect(courseCompletionService.refreshCourseCompletion).not.toHaveBeenCalled();
  });

  it("records the user who removed the content and the learner's course language", async () => {
    await courseProgressRecountService.recountCourseProgress({
      courseId: RECOUNTED_COURSE_ID,
      chapterId: null,
      actorId: CONTENT_REMOVER_ID,
      studentIds: [LEARNER_IDS.FIRST],
    });

    expect(lessonProgressAccessService.resolveProgressActor).toHaveBeenCalledWith(
      CONTENT_REMOVER_ID,
      undefined,
    );
    expect(courseCompletionService.refreshCourseCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: LEARNER_IDS.FIRST,
        actor: CONTENT_REMOVER,
        language: RECOUNTED_COURSE_LANGUAGE,
      }),
    );
  });

  it("names the learner when the user who removed the content no longer exists", async () => {
    lessonProgressAccessService.resolveProgressActor
      .mockRejectedValueOnce(new NotFoundException("adminUserView.error.userNotFound"))
      .mockResolvedValueOnce(LEARNER);

    const failedStudentIds = await courseProgressRecountService.recountCourseProgress({
      courseId: RECOUNTED_COURSE_ID,
      chapterId: null,
      actorId: CONTENT_REMOVER_ID,
      studentIds: [LEARNER_IDS.FIRST],
    });

    expect(failedStudentIds).toEqual([]);
    expect(lessonProgressAccessService.resolveProgressActor).toHaveBeenLastCalledWith(
      LEARNER_IDS.FIRST,
      undefined,
      db,
    );
    expect(courseCompletionService.refreshCourseCompletion).toHaveBeenCalledWith(
      expect.objectContaining({ studentId: LEARNER_IDS.FIRST, actor: LEARNER }),
    );
  });
});
