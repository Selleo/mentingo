import { Injectable } from "@nestjs/common";
import { match } from "ts-pattern";

import { CertificatesService } from "src/certificates/certificates.service";
import { CourseRepetitionService } from "src/course-repetition/course-repetition.service";
import { CourseCompletedEvent } from "src/events";
import { UserChapterFinishedEvent } from "src/events/user/user-chapter-finished.event";
import { UserCourseFinishedEvent } from "src/events/user/user-course-finished.event";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { StatisticsRepository } from "src/statistics/repositories/statistics.repository";
import { CourseProgressRepository } from "src/studentLessonProgress/repositories/course-progress.repository";
import { LessonProgressRepository } from "src/studentLessonProgress/repositories/lesson-progress.repository";
import {
  COURSE_COMPLETION_STEPS,
  COURSE_PROGRESS_RECOUNT_REASONS,
  type CourseCompletionChange,
  type CourseCompletionFacts,
  type CourseCompletionStep,
  type RefreshChapterProgressParams,
  type RefreshCourseCompletionParams,
} from "src/studentLessonProgress/studentLessonProgress.type";

import type { DatabasePg } from "src/common";

@Injectable()
export class CourseCompletionService {
  constructor(
    private readonly lessonProgressRepository: LessonProgressRepository,
    private readonly courseProgressRepository: CourseProgressRepository,
    private readonly courseRepetitionService: CourseRepetitionService,
    private readonly certificatesService: CertificatesService,
    private readonly statisticsRepository: StatisticsRepository,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  /** Recounts the learner's finished lessons in a chapter and announces a newly finished chapter. */
  async refreshChapterProgress({
    courseId,
    chapterId,
    studentId,
    lessonCount,
    actor,
    dbInstance,
  }: RefreshChapterProgressParams) {
    const completedLessonCount =
      await this.lessonProgressRepository.countCompletedActiveLessonsInChapter(
        chapterId,
        studentId,
        dbInstance,
      );
    const learningStateId = await this.courseProgressRepository.findActiveCourseLearningStateId(
      { studentId, courseId },
      dbInstance,
    );
    const chapterProgress = {
      studentId,
      courseId,
      chapterId,
      learningStateId,
      completedLessonCount,
    };

    if (completedLessonCount !== lessonCount) {
      return this.courseProgressRepository.upsertUnfinishedChapterProgress(
        chapterProgress,
        dbInstance,
      );
    }

    const wasChapterFinished = await this.courseProgressRepository.hasFinishedActiveChapterProgress(
      { studentId, courseId, chapterId },
      dbInstance,
    );

    if (!wasChapterFinished) {
      await this.outboxPublisher.publish(
        new UserChapterFinishedEvent({ chapterId, courseId, userId: studentId, actor }),
        dbInstance,
      );
    }

    await this.courseProgressRepository.upsertFinishedChapterProgress(chapterProgress, dbInstance);
  }

  /** Marks the learner's course completed or in progress from their finished chapters. */
  async refreshCourseCompletion(params: RefreshCourseCompletionParams) {
    await this.lessonProgressRepository.withProgressTransaction(params.dbInstance, (transaction) =>
      this.refreshCourseCompletionInTransaction({ ...params, dbInstance: transaction }),
    );
  }

  private async refreshCourseCompletionInTransaction(
    params: RefreshCourseCompletionParams & { dbInstance: DatabasePg },
  ) {
    const { courseId, studentId, dbInstance } = params;
    const studentCourseKey = { studentId, courseId };

    const repetitionInfo = await this.courseRepetitionService.getInfo(
      courseId,
      studentId,
      dbInstance,
    );
    const finishedChapterCount = await this.courseProgressRepository.countFinishedActiveChapters(
      studentCourseKey,
      dbInstance,
    );
    const completionState = await this.courseProgressRepository.findStudentCourseCompletionState(
      studentCourseKey,
      dbInstance,
    );
    const courseCompletionChange = { ...params, finishedChapterCount, repetitionInfo };
    const courseCompletionStep = this.selectCourseCompletionStep({
      isRepeating: Boolean(repetitionInfo.repetition),
      isCompleted: Boolean(completionState?.completedAt),
      hasFinishedEveryChapter: this.hasFinishedEveryChapter(
        finishedChapterCount,
        completionState?.chapterCount,
      ),
      recountReason: params.recountReason,
    });

    await match(courseCompletionStep)
      .with(COURSE_COMPLETION_STEPS.COMPLETE_COURSE, () =>
        this.completeCourse(courseCompletionChange),
      )
      .with(COURSE_COMPLETION_STEPS.KEEP_COURSE_COMPLETED, () =>
        this.keepCourseCompleted(courseCompletionChange),
      )
      .with(COURSE_COMPLETION_STEPS.MARK_COURSE_IN_PROGRESS, () =>
        this.markCourseInProgress(courseCompletionChange),
      )
      .with(COURSE_COMPLETION_STEPS.UPDATE_REPETITION_PROGRESS, () =>
        this.updateRepetitionProgress(courseCompletionChange),
      )
      .exhaustive();
  }

  /** A course without non-empty chapters has nothing to finish, so it never counts as finished. */
  private hasFinishedEveryChapter(finishedChapterCount: number, chapterCount?: number | null) {
    if (!chapterCount) return false;

    return finishedChapterCount >= chapterCount;
  }

  /**
   * A completed course stays completed when content changes or lessons progress; only a lesson
   * the learner reopens withdraws it, so issued certificates keep matching the learner's record.
   */
  private selectCourseCompletionStep(completionFacts: CourseCompletionFacts): CourseCompletionStep {
    return match(completionFacts)
      .with(
        { isRepeating: true, hasFinishedEveryChapter: true },
        () => COURSE_COMPLETION_STEPS.COMPLETE_COURSE,
      )
      .with({ isRepeating: true }, () => COURSE_COMPLETION_STEPS.UPDATE_REPETITION_PROGRESS)
      .with(
        { isCompleted: false, hasFinishedEveryChapter: true },
        () => COURSE_COMPLETION_STEPS.COMPLETE_COURSE,
      )
      .with({ isCompleted: false }, () => COURSE_COMPLETION_STEPS.MARK_COURSE_IN_PROGRESS)
      .with(
        {
          recountReason: COURSE_PROGRESS_RECOUNT_REASONS.LESSON_REOPENED,
          hasFinishedEveryChapter: false,
        },
        () => COURSE_COMPLETION_STEPS.MARK_COURSE_IN_PROGRESS,
      )
      .otherwise(() => COURSE_COMPLETION_STEPS.KEEP_COURSE_COMPLETED);
  }

  private async completeCourse(courseCompletionChange: CourseCompletionChange) {
    const { courseId, studentId, actor, dbInstance, finishedChapterCount, repetitionInfo } =
      courseCompletionChange;

    await this.courseRepetitionService.complete(
      courseId,
      studentId,
      finishedChapterCount,
      dbInstance,
    );

    const studentCourseCompletion = {
      studentId,
      courseId,
      finishedChapterCount,
      language: courseCompletionChange.language,
    };
    const completedStudentCourse = await match(Boolean(repetitionInfo.repetition))
      .with(true, () =>
        this.courseProgressRepository.replaceStudentCourseCompletion(
          studentCourseCompletion,
          dbInstance,
        ),
      )
      .with(false, () =>
        this.courseProgressRepository.markStudentCourseCompleted(
          studentCourseCompletion,
          dbInstance,
        ),
      )
      .exhaustive();

    if (!completedStudentCourse) return;

    const courseCompletionDetails = await this.courseProgressRepository.findCourseCompletionDetails(
      { studentId, courseId },
      dbInstance,
    );

    await this.outboxPublisher.publish(
      new CourseCompletedEvent({ ...courseCompletionDetails, courseId }),
      dbInstance,
    );
    await this.outboxPublisher.publish(
      new UserCourseFinishedEvent({ userId: studentId, courseId, actor }),
      dbInstance,
    );

    await this.recordCourseCompletionOutcome(courseCompletionChange);
  }

  private async recordCourseCompletionOutcome({
    courseId,
    studentId,
    dbInstance,
    repetitionInfo,
  }: CourseCompletionChange) {
    const isFirstCompletion = !repetitionInfo.repetition;
    const hasCertificate = await this.courseProgressRepository.findCourseHasCertificate(
      courseId,
      dbInstance,
    );

    if (!hasCertificate) {
      if (isFirstCompletion)
        await this.statisticsRepository.updatePaidPurchasedCoursesStats(courseId, dbInstance);
      return;
    }

    if (isFirstCompletion)
      await this.statisticsRepository.updateCompletedAsFreemiumCoursesStats(courseId, dbInstance);

    await this.certificatesService.createCertificate(studentId, courseId, dbInstance);
  }

  private async keepCourseCompleted({
    courseId,
    studentId,
    dbInstance,
    finishedChapterCount,
  }: CourseCompletionChange) {
    const studentCourseProgress = { studentId, courseId, finishedChapterCount };

    await this.courseProgressRepository.updateStudentCourseFinishedChapterCount(
      studentCourseProgress,
      dbInstance,
    );
    await this.courseProgressRepository.updateCurrentLearningStateFinishedChapterCount(
      studentCourseProgress,
      dbInstance,
    );
  }

  private async markCourseInProgress({
    courseId,
    studentId,
    dbInstance,
    finishedChapterCount,
  }: CourseCompletionChange) {
    const studentCourseProgress = { studentId, courseId, finishedChapterCount };

    await this.courseProgressRepository.markStudentCourseInProgress(
      studentCourseProgress,
      dbInstance,
    );
    await this.courseProgressRepository.reopenCurrentLearningState(
      studentCourseProgress,
      dbInstance,
    );
  }

  private async updateRepetitionProgress({
    dbInstance,
    finishedChapterCount,
    repetitionInfo,
  }: CourseCompletionChange) {
    if (!repetitionInfo.repetition) return;

    await this.courseProgressRepository.updateLearningStateFinishedChapterCount(
      repetitionInfo.repetition.id,
      finishedChapterCount,
      dbInstance,
    );
  }
}
