import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { match } from "ts-pattern";

import { DatabasePg } from "src/common";
import { activeLearningState } from "src/course-repetition/course-learning-state.sql";
import { activeLearningStateId } from "src/course-repetition/course-repetition.service";
import { DB } from "src/storage/db/db.providers";
import {
  aiMentorStudentLessonProgress,
  chapters,
  lessons,
  studentLessonProgress,
} from "src/storage/schema";

import type { SupportedLanguages } from "@repo/shared";
import type { UUIDType } from "src/common";
import type {
  AiMentorProgressData,
  LessonProgressCompletion,
} from "src/studentLessonProgress/studentLessonProgress.type";

type LessonProgressKey = {
  lessonId: UUIDType;
  studentId: UUIDType;
};

type LessonProgressRowKey = LessonProgressKey & {
  chapterId: UUIDType;
  learningStateId: UUIDType | null;
};

type LessonProgressAnswer = {
  completedQuestionCount: number;
  languageAnswered: SupportedLanguages | null;
};

type QuizAttemptProgress = LessonProgressRowKey &
  LessonProgressAnswer & {
    attempts: number;
    quizScore: number;
    isQuizPassed: boolean;
    isCompleted: boolean;
  };

@Injectable()
export class LessonProgressRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  /** Reuses a caller's transaction, or opens one when the caller passed none. */
  async withProgressTransaction<T>(
    dbInstance: DatabasePg | undefined,
    callback: (transaction: DatabasePg) => Promise<T>,
  ): Promise<T> {
    if (!dbInstance || dbInstance === this.db) return this.db.transaction(callback);

    return callback(dbInstance);
  }

  async findLessonPlacement(lessonId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [lessonPlacement] = await dbInstance
      .select({
        id: lessons.id,
        type: lessons.type,
        chapterId: chapters.id,
        chapterLessonCount: chapters.lessonCount,
        courseId: chapters.courseId,
      })
      .from(lessons)
      .leftJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(eq(lessons.id, lessonId));

    return lessonPlacement;
  }

  async findActiveLearningStateId(
    studentId: UUIDType,
    lessonId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return activeLearningStateId(dbInstance, studentId, lessonId);
  }

  async findActiveLessonProgress(lessonProgressKey: LessonProgressKey, dbInstance = this.db) {
    const [lessonProgress] = await dbInstance
      .select()
      .from(studentLessonProgress)
      .where(this.activeLessonProgressCondition(lessonProgressKey));

    return lessonProgress;
  }

  async upsertLessonProgressAnswer(
    lessonProgress: LessonProgressRowKey & LessonProgressAnswer,
    dbInstance: DatabasePg = this.db,
  ) {
    const { completedQuestionCount, languageAnswered } = lessonProgress;

    const [savedLessonProgress] = await dbInstance
      .insert(studentLessonProgress)
      .values(lessonProgress)
      .onConflictDoUpdate({
        target: this.lessonProgressConflictTarget(),
        set: { completedQuestionCount, languageAnswered },
      })
      .returning();

    return savedLessonProgress;
  }

  async insertLessonProgressIfMissing(
    lessonProgress: LessonProgressRowKey,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance.insert(studentLessonProgress).values(lessonProgress).onConflictDoNothing();
  }

  async markActiveLessonProgressStarted(
    lessonProgressKey: LessonProgressKey,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(studentLessonProgress)
      .set({ isStarted: true })
      .where(this.activeLessonProgressCondition(lessonProgressKey));
  }

  async completeActiveLessonProgress(
    lessonProgress: LessonProgressCompletion,
    dbInstance: DatabasePg = this.db,
  ) {
    const { completedQuestionCount, languageAnswered } = lessonProgress;

    return dbInstance
      .update(studentLessonProgress)
      .set({ completedAt: sql`now()`, completedQuestionCount, languageAnswered })
      .where(
        and(
          this.activeLessonProgressCondition(lessonProgress),
          isNull(studentLessonProgress.completedAt),
        ),
      )
      .returning();
  }

  async clearActiveLessonCompletion(
    lessonProgressKey: LessonProgressKey,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .update(studentLessonProgress)
      .set({ completedAt: null })
      .where(
        and(
          this.activeLessonProgressCondition(lessonProgressKey),
          isNotNull(studentLessonProgress.completedAt),
        ),
      )
      .returning();
  }

  async resetActiveLessonProgress(
    lessonProgressKey: LessonProgressKey,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .update(studentLessonProgress)
      .set({ completedAt: null, isStarted: false })
      .where(
        and(
          this.activeLessonProgressCondition(lessonProgressKey),
          or(
            isNotNull(studentLessonProgress.completedAt),
            eq(studentLessonProgress.isStarted, true),
          ),
        ),
      )
      .returning();
  }

  async upsertQuizAttemptProgress(
    { isCompleted, ...quizAttempt }: QuizAttemptProgress,
    dbInstance: DatabasePg = this.db,
  ) {
    const completedAt = match(isCompleted)
      .with(true, () => sql`now()`)
      .with(false, () => null)
      .exhaustive();

    return dbInstance
      .insert(studentLessonProgress)
      .values({ ...quizAttempt, attempts: 1, completedAt })
      .onConflictDoUpdate({
        target: this.lessonProgressConflictTarget(),
        set: {
          attempts: quizAttempt.attempts,
          isQuizPassed: quizAttempt.isQuizPassed,
          completedQuestionCount: quizAttempt.completedQuestionCount,
          quizScore: quizAttempt.quizScore,
          languageAnswered: quizAttempt.languageAnswered,
          completedAt,
        },
      });
  }

  async countCompletedActiveLessonsInChapter(
    chapterId: UUIDType,
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [completedLessons] = await dbInstance
      .select({ count: sql<number>`count(*)::INTEGER` })
      .from(studentLessonProgress)
      .where(
        and(
          eq(studentLessonProgress.chapterId, chapterId),
          eq(studentLessonProgress.studentId, studentId),
          activeLearningState(studentLessonProgress.learningStateId),
          isNotNull(studentLessonProgress.completedAt),
        ),
      );

    return completedLessons.count;
  }

  async findAiMentorProgress(studentLessonProgressId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [aiMentorProgress] = await dbInstance
      .select()
      .from(aiMentorStudentLessonProgress)
      .where(eq(aiMentorStudentLessonProgress.studentLessonProgressId, studentLessonProgressId));

    return aiMentorProgress;
  }

  async insertAiMentorProgress(
    studentLessonProgressId: UUIDType,
    aiMentorProgressData: AiMentorProgressData,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .insert(aiMentorStudentLessonProgress)
      .values({ ...aiMentorProgressData, studentLessonProgressId });
  }

  async updateAiMentorProgress(
    studentLessonProgressId: UUIDType,
    aiMentorProgressData: AiMentorProgressData,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(aiMentorStudentLessonProgress)
      .set(aiMentorProgressData)
      .where(eq(aiMentorStudentLessonProgress.studentLessonProgressId, studentLessonProgressId));
  }

  private activeLessonProgressCondition({ lessonId, studentId }: LessonProgressKey) {
    return and(
      eq(studentLessonProgress.lessonId, lessonId),
      eq(studentLessonProgress.studentId, studentId),
      activeLearningState(studentLessonProgress.learningStateId),
    );
  }

  private lessonProgressConflictTarget() {
    return [
      studentLessonProgress.studentId,
      studentLessonProgress.lessonId,
      studentLessonProgress.chapterId,
      studentLessonProgress.learningStateId,
    ];
  }
}
