import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { match } from "ts-pattern";

import { LessonCompletedEvent, LessonProgressChangedEvent, QuizCompletedEvent } from "src/events";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { OutboxPublisher } from "src/outbox/outbox.publisher";

import { LessonProgressRepository } from "./repositories/lesson-progress.repository";
import { CourseCompletionService } from "./services/course-completion.service";
import { LessonProgressAccessService } from "./services/lesson-progress-access.service";
import {
  COURSE_PROGRESS_RECOUNT_REASONS,
  LESSON_TYPES_STARTED_ON_OPEN,
  STUDENT_LESSON_PROGRESS_MESSAGE_KEYS,
  type FinishQuizProgressParams,
  type LessonCompletionEvidence,
  type LessonProgressAccessResult,
  type LessonProgressCompletion,
  type MarkLessonAsCompletedParams,
  type MarkLessonAsIncompleteParams,
  type MarkLessonProgressResult,
  type RefreshChapterAndCourseProgressParams,
} from "./studentLessonProgress.type";

import type { PermissionKey, SupportedLanguages } from "@repo/shared";
import type { ResponseAiJudgeJudgementBody } from "src/ai/utils/ai.schema";
import type { DatabasePg, UUIDType } from "src/common";

/** Entry point for learner progress: starting, completing and reopening lessons. */
@Injectable()
export class StudentLessonProgressService {
  constructor(
    private readonly lessonProgressAccessService: LessonProgressAccessService,
    private readonly courseCompletionService: CourseCompletionService,
    private readonly lessonProgressRepository: LessonProgressRepository,
    private readonly localizationService: LocalizationService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async getLessonProgressAccess(
    id: UUIDType,
    studentId: UUIDType,
    userPermissions: PermissionKey[] = [],
    dbInstance?: DatabasePg,
  ): Promise<LessonProgressAccessResult | null> {
    return this.lessonProgressAccessService.getLessonProgressAccess(
      id,
      studentId,
      userPermissions,
      dbInstance,
    );
  }

  async markLessonAsCompleted({
    id,
    studentId,
    userPermissions = [],
    actor,
    quizCompleted = false,
    completedQuestionCount = 0,
    dbInstance,
    aiMentorLessonData,
    language,
    isQuizPassed = false,
  }: MarkLessonAsCompletedParams): Promise<MarkLessonProgressResult> {
    const lessonAccess = await this.lessonProgressAccessService.resolveTrackableLessonAccess({
      lessonId: id,
      studentId,
      userPermissions,
      dbInstance,
    });

    if (!lessonAccess) return { messageKey: null };

    const wasAlreadyCompleted = lessonAccess.lessonIsCompleted;
    const { language: answeredLanguage } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      id,
      language,
    );
    const lesson = await this.findLessonPlacementOrThrow(id, dbInstance);
    const completionEvidence = {
      lessonType: lesson.type,
      quizCompleted,
      isQuizPassed,
      aiMentorLessonData,
    };

    if (!wasAlreadyCompleted) this.ensureCompletionEvidenceProvided(completionEvidence);

    const lessonProgressKey = { lessonId: id, studentId };
    const lessonProgressAnswer = { completedQuestionCount, languageAnswered: answeredLanguage };
    const existingLessonProgress = await this.lessonProgressRepository.findActiveLessonProgress(
      lessonProgressKey,
      dbInstance,
    );
    const currentLessonProgress =
      existingLessonProgress ??
      (await this.createAnsweredLessonProgress(
        { ...lessonProgressKey, ...lessonProgressAnswer },
        lesson.chapterId,
        dbInstance,
      ));

    const lessonCompleted =
      !existingLessonProgress?.completedAt &&
      this.hasMetCompletionCriteria(completionEvidence) &&
      (await this.completeLessonProgress(
        { ...lessonProgressKey, ...lessonProgressAnswer },
        dbInstance,
      ));

    if (lesson.type === LESSON_TYPES.AI_MENTOR && aiMentorLessonData)
      await this.saveAiMentorProgress(currentLessonProgress.id, aiMentorLessonData, dbInstance);

    const progressActor = await this.lessonProgressAccessService.resolveProgressActor(
      studentId,
      actor,
      dbInstance,
    );

    if (lessonCompleted || isQuizPassed) {
      await this.outboxPublisher.publish(
        new LessonCompletedEvent({
          userId: studentId,
          courseId: lesson.courseId,
          lessonId: lesson.id,
          actor: progressActor,
        }),
        dbInstance,
      );
    }

    if (lessonCompleted || isQuizPassed || wasAlreadyCompleted) {
      await this.refreshChapterAndCourseProgress({
        lesson,
        studentId,
        actor: progressActor,
        recountReason: COURSE_PROGRESS_RECOUNT_REASONS.LESSON_PROGRESSED,
        dbInstance,
        language: answeredLanguage,
      });
    }

    return {
      messageKey: match(lessonCompleted)
        .with(true, () => STUDENT_LESSON_PROGRESS_MESSAGE_KEYS.LESSON_COMPLETED)
        .with(false, () => null)
        .exhaustive(),
    };
  }

  async markLessonAsIncomplete(
    params: MarkLessonAsIncompleteParams,
  ): Promise<MarkLessonProgressResult> {
    return this.lessonProgressRepository.withProgressTransaction(params.dbInstance, (transaction) =>
      this.reopenLessonInTransaction({ ...params, dbInstance: transaction }),
    );
  }

  async markLessonAsStarted(
    id: UUIDType,
    studentId: UUIDType,
    userPermissions: PermissionKey[] = [],
    dbInstance?: DatabasePg,
  ) {
    const lessonAccess = await this.lessonProgressAccessService.resolveTrackableLessonAccess({
      lessonId: id,
      studentId,
      userPermissions,
      dbInstance,
    });

    if (!lessonAccess || lessonAccess.lessonIsCompleted) return;

    const lessonProgressKey = { lessonId: id, studentId };
    const existingLessonProgress = await this.lessonProgressRepository.findActiveLessonProgress(
      lessonProgressKey,
      dbInstance,
    );

    if (existingLessonProgress?.isStarted) return;

    if (!existingLessonProgress) {
      await this.lessonProgressRepository.insertLessonProgressIfMissing(
        {
          ...lessonProgressKey,
          chapterId: lessonAccess.chapterId,
          learningStateId: await this.lessonProgressRepository.findActiveLearningStateId(
            studentId,
            id,
            dbInstance,
          ),
        },
        dbInstance,
      );
    }

    if (LESSON_TYPES_STARTED_ON_OPEN.includes(lessonAccess.lessonType))
      await this.lessonProgressRepository.markActiveLessonProgressStarted(
        lessonProgressKey,
        dbInstance,
      );
  }

  /** Records a graded quiz attempt: progress, lesson completion when passed and the completed event. */
  async finishQuizProgress(params: FinishQuizProgressParams) {
    const { dbInstance, questionCount, isQuizPassed } = params;

    await this.updateQuizProgress(
      params.chapterId,
      params.lessonId,
      params.studentId,
      questionCount,
      params.score,
      params.attemptNumber,
      isQuizPassed,
      true,
      dbInstance,
      params.language,
    );

    if (isQuizPassed) {
      await this.markLessonAsCompleted({
        id: params.lessonId,
        studentId: params.studentId,
        userPermissions: params.userPermissions,
        actor: params.actor,
        quizCompleted: true,
        completedQuestionCount: questionCount,
        dbInstance,
        isQuizPassed,
        language: params.language,
      });
    }

    await this.outboxPublisher.publish(
      new QuizCompletedEvent({
        userId: params.studentId,
        courseId: params.courseId,
        lessonId: params.lessonId,
        correctAnswers: params.correctAnswerCount,
        wrongAnswers: questionCount - params.correctAnswerCount,
        score: params.score,
        isSupportMode: params.isSupportMode,
      }),
      dbInstance,
    );
  }

  async updateQuizProgress(
    chapterId: UUIDType,
    lessonId: UUIDType,
    userId: UUIDType,
    completedQuestionCount: number,
    quizScore: number,
    attempts: number,
    isQuizPassed: boolean,
    isCompleted: boolean,
    trx?: DatabasePg,
    languageAnswered?: SupportedLanguages | null,
  ) {
    const { language: baseLanguage } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      lessonId,
      languageAnswered || undefined,
    );

    return this.lessonProgressRepository.upsertQuizAttemptProgress(
      {
        lessonId,
        chapterId,
        studentId: userId,
        learningStateId: await this.lessonProgressRepository.findActiveLearningStateId(
          userId,
          lessonId,
          trx,
        ),
        attempts,
        isQuizPassed,
        isCompleted,
        completedQuestionCount,
        quizScore,
        languageAnswered: languageAnswered === null ? null : baseLanguage,
      },
      trx,
    );
  }

  private async reopenLessonInTransaction({
    id,
    studentId,
    userPermissions = [],
    actor,
    dbInstance,
    resetStarted = false,
  }: MarkLessonAsIncompleteParams & { dbInstance: DatabasePg }): Promise<MarkLessonProgressResult> {
    const lessonAccess = await this.lessonProgressAccessService.resolveTrackableLessonAccess({
      lessonId: id,
      studentId,
      userPermissions,
      dbInstance,
    });

    if (!lessonAccess) return { messageKey: null };

    const lesson = await this.findLessonPlacementOrThrow(id, dbInstance);
    const lessonProgressKey = { lessonId: lesson.id, studentId };

    const reopenedLessonProgress = await match(resetStarted)
      .with(true, () =>
        this.lessonProgressRepository.resetActiveLessonProgress(lessonProgressKey, dbInstance),
      )
      .with(false, () =>
        this.lessonProgressRepository.clearActiveLessonCompletion(lessonProgressKey, dbInstance),
      )
      .exhaustive();

    if (reopenedLessonProgress.length === 0) return { messageKey: null };

    const progressActor = await this.lessonProgressAccessService.resolveProgressActor(
      studentId,
      actor,
      dbInstance,
    );

    await this.refreshChapterAndCourseProgress({
      lesson,
      studentId,
      actor: progressActor,
      recountReason: COURSE_PROGRESS_RECOUNT_REASONS.LESSON_REOPENED,
      dbInstance,
    });
    await this.outboxPublisher.publish(
      new LessonProgressChangedEvent({
        userId: studentId,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        actor: progressActor,
      }),
      dbInstance,
    );

    return {
      messageKey: match(resetStarted)
        .with(true, () => STUDENT_LESSON_PROGRESS_MESSAGE_KEYS.LESSON_PROGRESS_RESET)
        .with(false, () => STUDENT_LESSON_PROGRESS_MESSAGE_KEYS.LESSON_PROGRESS_UPDATED)
        .exhaustive(),
    };
  }

  private async findLessonPlacementOrThrow(lessonId: UUIDType, dbInstance?: DatabasePg) {
    const lessonPlacement = await this.lessonProgressRepository.findLessonPlacement(
      lessonId,
      dbInstance,
    );

    if (
      !lessonPlacement?.chapterId ||
      !lessonPlacement.courseId ||
      !lessonPlacement.chapterLessonCount
    ) {
      throw new NotFoundException("adminCourseView.errors.notFound.lesson");
    }

    return {
      ...lessonPlacement,
      chapterId: lessonPlacement.chapterId,
      courseId: lessonPlacement.courseId,
      chapterLessonCount: lessonPlacement.chapterLessonCount,
    };
  }

  private ensureCompletionEvidenceProvided({
    lessonType,
    quizCompleted,
    aiMentorLessonData,
  }: LessonCompletionEvidence) {
    match(lessonType)
      .with(LESSON_TYPES.QUIZ, () => {
        if (!quizCompleted)
          throw new BadRequestException("studentLessonView.error.quizNotCompleted");
      })
      .with(LESSON_TYPES.AI_MENTOR, () => {
        if (!aiMentorLessonData)
          throw new BadRequestException("studentLessonView.error.aiMentorDataRequired");
      })
      .otherwise(() => undefined);
  }

  private hasMetCompletionCriteria({
    lessonType,
    isQuizPassed,
    aiMentorLessonData,
  }: LessonCompletionEvidence) {
    return match(lessonType)
      .with(LESSON_TYPES.QUIZ, () => isQuizPassed)
      .with(LESSON_TYPES.AI_MENTOR, () => Boolean(aiMentorLessonData?.passed))
      .otherwise(() => true);
  }

  private async createAnsweredLessonProgress(
    lessonProgressCompletion: LessonProgressCompletion,
    chapterId: UUIDType,
    dbInstance?: DatabasePg,
  ) {
    const learningStateId = await this.lessonProgressRepository.findActiveLearningStateId(
      lessonProgressCompletion.studentId,
      lessonProgressCompletion.lessonId,
      dbInstance,
    );

    return this.lessonProgressRepository.upsertLessonProgressAnswer(
      { ...lessonProgressCompletion, chapterId, learningStateId },
      dbInstance,
    );
  }

  private async completeLessonProgress(
    lessonProgressCompletion: LessonProgressCompletion,
    dbInstance?: DatabasePg,
  ) {
    const completedLessonProgress =
      await this.lessonProgressRepository.completeActiveLessonProgress(
        lessonProgressCompletion,
        dbInstance,
      );

    return completedLessonProgress.length > 0;
  }

  private async saveAiMentorProgress(
    studentLessonProgressId: UUIDType,
    {
      criteria: _criteria,
      blockingErrors: _blockingErrors,
      ...aiMentorProgressData
    }: ResponseAiJudgeJudgementBody,
    dbInstance?: DatabasePg,
  ) {
    const existingAiMentorProgress = await this.lessonProgressRepository.findAiMentorProgress(
      studentLessonProgressId,
      dbInstance,
    );

    await match(Boolean(existingAiMentorProgress))
      .with(true, () =>
        this.lessonProgressRepository.updateAiMentorProgress(
          studentLessonProgressId,
          aiMentorProgressData,
          dbInstance,
        ),
      )
      .with(false, () =>
        this.lessonProgressRepository.insertAiMentorProgress(
          studentLessonProgressId,
          aiMentorProgressData,
          dbInstance,
        ),
      )
      .exhaustive();
  }

  private async refreshChapterAndCourseProgress({
    lesson,
    studentId,
    actor,
    recountReason,
    dbInstance,
    language,
  }: RefreshChapterAndCourseProgressParams) {
    await this.courseCompletionService.refreshChapterProgress({
      courseId: lesson.courseId,
      chapterId: lesson.chapterId,
      studentId,
      lessonCount: lesson.chapterLessonCount,
      actor,
      dbInstance,
    });
    await this.courseCompletionService.refreshCourseCompletion({
      courseId: lesson.courseId,
      studentId,
      actor,
      recountReason,
      dbInstance,
      language,
    });
  }
}
