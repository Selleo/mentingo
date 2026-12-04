import { Injectable, Logger } from "@nestjs/common";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { CourseProgressRepository } from "src/studentLessonProgress/repositories/course-progress.repository";
import { LessonProgressRepository } from "src/studentLessonProgress/repositories/lesson-progress.repository";
import {
  COURSE_PROGRESS_RECOUNT_JOB_NAME,
  COURSE_PROGRESS_RECOUNT_PAGE_SIZE,
  COURSE_PROGRESS_RECOUNT_REASONS,
  type CourseProgressRecountScope,
} from "src/studentLessonProgress/studentLessonProgress.type";

import { CourseCompletionService } from "./course-completion.service";
import { LessonProgressAccessService } from "./lesson-progress-access.service";

import type { UUIDType } from "src/common";
import type { CourseProgressRecountJobData } from "src/studentLessonProgress/schemas/course-progress-recount-job.schema";

type RecountedChapter = { id: UUIDType; lessonCount: number } | null;

@Injectable()
export class CourseProgressRecountService {
  private readonly logger = new Logger(CourseProgressRecountService.name);

  constructor(
    private readonly courseProgressRepository: CourseProgressRepository,
    private readonly lessonProgressRepository: LessonProgressRepository,
    private readonly courseCompletionService: CourseCompletionService,
    private readonly lessonProgressAccessService: LessonProgressAccessService,
    private readonly queueService: QueueService,
  ) {}

  /** Queues the recount; a retried outbox delivery reuses the job of the same event. */
  async requestCourseProgressRecount(
    { courseId, chapterId }: Pick<CourseProgressRecountScope, "courseId" | "chapterId">,
    { tenantId, eventId }: { tenantId: UUIDType; eventId: string },
  ) {
    await this.queueService.enqueue<CourseProgressRecountJobData>(
      QUEUE_NAMES.COURSE_PROGRESS_RECOUNT,
      COURSE_PROGRESS_RECOUNT_JOB_NAME,
      { tenantId, courseId, chapterId },
      {
        jobId: eventId,
        attempts: 5,
        backoff: { type: "exponential", delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }

  /**
   * Recounts the stored progress of every affected learner, page by page and one short
   * transaction per learner. A failing learner does not stop the others; the learners whose
   * recount failed are returned so only they are retried.
   */
  async recountCourseProgress({
    courseId,
    chapterId,
    studentIds,
  }: CourseProgressRecountScope): Promise<UUIDType[]> {
    const recountedChapter = await this.findRecountedChapter(courseId, chapterId);

    if (chapterId && !recountedChapter) return [];

    const scope = { courseId, chapterId };
    const failedStudentIds: UUIDType[] = [];
    let learnerPage = studentIds ?? (await this.findAffectedLearnerPage(scope, null));

    while (learnerPage.length > 0) {
      for (const studentId of learnerPage) {
        const isRecounted = await this.recountLearnerProgress(
          studentId,
          courseId,
          recountedChapter,
        );

        if (!isRecounted) failedStudentIds.push(studentId);
      }

      learnerPage = await this.findNextLearnerPage(scope, learnerPage, Boolean(studentIds));
    }

    return failedStudentIds;
  }

  private async findRecountedChapter(
    courseId: UUIDType,
    chapterId: UUIDType | null,
  ): Promise<RecountedChapter> {
    if (!chapterId) return null;

    const lessonCount = await this.courseProgressRepository.findChapterLessonCount(
      courseId,
      chapterId,
    );

    if (lessonCount === undefined) return null;

    return { id: chapterId, lessonCount };
  }

  private async findNextLearnerPage(
    scope: Pick<CourseProgressRecountScope, "courseId" | "chapterId">,
    learnerPage: UUIDType[],
    isRetryingGivenLearners: boolean,
  ) {
    const isLastPage = learnerPage.length < COURSE_PROGRESS_RECOUNT_PAGE_SIZE;

    if (isRetryingGivenLearners || isLastPage) return [];

    return this.findAffectedLearnerPage(scope, learnerPage[learnerPage.length - 1] ?? null);
  }

  private async findAffectedLearnerPage(
    { courseId, chapterId }: Pick<CourseProgressRecountScope, "courseId" | "chapterId">,
    afterStudentId: UUIDType | null,
  ) {
    const learnerPageRequest = { afterStudentId, limit: COURSE_PROGRESS_RECOUNT_PAGE_SIZE };

    if (chapterId) {
      return this.courseProgressRepository.findEnrolledStudentIdsWithChapterProgress(
        courseId,
        chapterId,
        learnerPageRequest,
      );
    }

    return this.courseProgressRepository.findEnrolledStudentIdsWithFinishedChapters(
      courseId,
      learnerPageRequest,
    );
  }

  private async recountLearnerProgress(
    studentId: UUIDType,
    courseId: UUIDType,
    recountedChapter: RecountedChapter,
  ) {
    try {
      await this.lessonProgressRepository.withProgressTransaction(
        undefined,
        async (transaction) => {
          const actor = await this.lessonProgressAccessService.resolveProgressActor(
            studentId,
            undefined,
            transaction,
          );

          if (recountedChapter) {
            await this.courseCompletionService.refreshChapterProgress({
              courseId,
              chapterId: recountedChapter.id,
              studentId,
              lessonCount: recountedChapter.lessonCount,
              actor,
              dbInstance: transaction,
            });
          }

          await this.courseCompletionService.refreshCourseCompletion({
            courseId,
            studentId,
            actor,
            recountReason: COURSE_PROGRESS_RECOUNT_REASONS.COURSE_CONTENT_CHANGED,
            dbInstance: transaction,
          });
        },
      );

      return true;
    } catch (error) {
      this.logger.error(
        `Course progress recount failed for learner ${studentId} in course ${courseId}`,
        error instanceof Error ? error.stack : String(error),
      );

      return false;
    }
  }
}
