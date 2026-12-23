import { Inject, Injectable } from "@nestjs/common";
import { COURSE_ENROLLMENT, COURSE_LEARNING_STATE_KINDS } from "@repo/shared";
import { and, asc, desc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { setJsonbField } from "src/common/helpers/sqlHelpers";
import { activeLearningState } from "src/course-repetition/course-learning-state.sql";
import { activeCourseLearningStateId } from "src/course-repetition/course-repetition.service";
import {
  chaptersOfAllCourseVersions,
  chaptersOfCourseVersion,
  learnerCourseVersionViewer,
} from "src/course-versions/course-version.sql";
import { enrolledLearnerChapterCountSql } from "src/courses/utils/course-progress-sql";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import {
  chapters,
  courseLearningStates,
  courses,
  groupUsers,
  groups,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
  users,
} from "src/storage/schema";
import { PROGRESS_STATUSES } from "src/utils/types/progress.type";

import type { SupportedLanguages } from "@repo/shared";
import type { UUIDType } from "src/common";
import type { LearnerPageRequest } from "src/studentLessonProgress/studentLessonProgress.type";

type StudentCourseKey = {
  studentId: UUIDType;
  courseId: UUIDType;
};

type ChapterProgressCount = StudentCourseKey & {
  chapterId: UUIDType;
  learningStateId: UUIDType | null;
  completedLessonCount: number;
};

type StudentCourseCompletion = StudentCourseKey & {
  finishedChapterCount: number;
  language?: SupportedLanguages;
};

@Injectable()
export class CourseProgressRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async findActiveCourseLearningStateId(
    { studentId, courseId }: StudentCourseKey,
    dbInstance: DatabasePg = this.db,
  ) {
    return activeCourseLearningStateId(dbInstance, studentId, courseId);
  }

  async hasFinishedActiveChapterProgress(
    { studentId, courseId, chapterId }: StudentCourseKey & { chapterId: UUIDType },
    dbInstance: DatabasePg = this.db,
  ) {
    const [finishedChapterProgress] = await dbInstance
      .select({ id: studentChapterProgress.id })
      .from(studentChapterProgress)
      .where(
        and(
          eq(studentChapterProgress.studentId, studentId),
          eq(studentChapterProgress.courseId, courseId),
          eq(studentChapterProgress.chapterId, chapterId),
          activeLearningState(studentChapterProgress.learningStateId),
          isNotNull(studentChapterProgress.completedAt),
        ),
      )
      .limit(1);

    return Boolean(finishedChapterProgress);
  }

  async upsertFinishedChapterProgress(
    chapterProgress: ChapterProgressCount,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .insert(studentChapterProgress)
      .values({ ...chapterProgress, completedAt: sql`now()` })
      .onConflictDoUpdate({
        target: this.chapterProgressConflictTarget(),
        set: {
          completedLessonCount: chapterProgress.completedLessonCount,
          completedAt: sql`now()`,
        },
      });
  }

  async upsertUnfinishedChapterProgress(
    chapterProgress: ChapterProgressCount,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .insert(studentChapterProgress)
      .values(chapterProgress)
      .onConflictDoUpdate({
        target: this.chapterProgressConflictTarget(),
        set: {
          completedLessonCount: chapterProgress.completedLessonCount,
          completedAt: null,
        },
      });
  }

  async findChapterLessonCount(
    courseId: UUIDType,
    chapterId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [chapter] = await dbInstance
      .select({ lessonCount: chapters.lessonCount })
      .from(chapters)
      .where(and(eq(chapters.id, chapterId), chaptersOfAllCourseVersions(courseId)))
      .limit(1);

    return chapter?.lessonCount;
  }

  async findEnrolledStudentIdsWithChapterProgress(
    courseId: UUIDType,
    chapterId: UUIDType,
    { afterStudentId, limit }: LearnerPageRequest,
    dbInstance: DatabasePg = this.db,
  ) {
    const students = await dbInstance
      .selectDistinct({ studentId: studentCourses.studentId })
      .from(studentCourses)
      .innerJoin(users, eq(users.id, studentCourses.studentId))
      .leftJoin(
        studentChapterProgress,
        and(
          eq(studentChapterProgress.studentId, studentCourses.studentId),
          activeLearningState(studentChapterProgress.learningStateId),
          eq(studentChapterProgress.courseId, studentCourses.courseId),
          eq(studentChapterProgress.chapterId, chapterId),
        ),
      )
      .leftJoin(
        studentLessonProgress,
        and(
          eq(studentLessonProgress.studentId, studentCourses.studentId),
          activeLearningState(studentLessonProgress.learningStateId),
          eq(studentLessonProgress.chapterId, chapterId),
        ),
      )
      .where(
        and(
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          isNull(users.deletedAt),
          or(isNotNull(studentChapterProgress.id), isNotNull(studentLessonProgress.id)),
          this.afterStudentCondition(afterStudentId),
        ),
      )
      .orderBy(asc(studentCourses.studentId))
      .limit(limit);

    return students.map(({ studentId }) => studentId);
  }

  /**
   * Finished chapters that still count toward the course: chapters of the learner's version only,
   * with emptied chapters left out.
   */
  async countFinishedActiveChapters(
    { studentId, courseId }: StudentCourseKey,
    dbInstance: DatabasePg = this.db,
  ) {
    const [finishedChapters] = await dbInstance
      .select({
        count: sql<number>`COUNT(DISTINCT ${studentChapterProgress.chapterId})::INTEGER`,
      })
      .from(studentChapterProgress)
      .innerJoin(chapters, eq(chapters.id, studentChapterProgress.chapterId))
      .where(
        and(
          eq(studentChapterProgress.studentId, studentId),
          activeLearningState(studentChapterProgress.learningStateId),
          eq(studentChapterProgress.courseId, courseId),
          chaptersOfCourseVersion(courseId, learnerCourseVersionViewer(studentId)),
          isNotNull(studentChapterProgress.completedAt),
          gt(chapters.lessonCount, 0),
        ),
      );

    return finishedChapters.count;
  }

  /** The language of the learner's most recently answered lesson in the course. */
  async findLatestAnsweredLanguage(
    { studentId, courseId }: StudentCourseKey,
    dbInstance: DatabasePg = this.db,
  ) {
    const [latestAnswer] = await dbInstance
      .select({
        languageAnswered: sql<SupportedLanguages>`${studentLessonProgress.languageAnswered}`,
      })
      .from(studentLessonProgress)
      .innerJoin(chapters, eq(chapters.id, studentLessonProgress.chapterId))
      .where(
        and(
          eq(studentLessonProgress.studentId, studentId),
          chaptersOfAllCourseVersions(courseId),
          activeLearningState(studentLessonProgress.learningStateId),
          isNotNull(studentLessonProgress.languageAnswered),
        ),
      )
      .orderBy(desc(studentLessonProgress.updatedAt))
      .limit(1);

    return latestAnswer?.languageAnswered;
  }

  async findStudentCourseCompletionState(
    { studentId, courseId }: StudentCourseKey,
    dbInstance: DatabasePg = this.db,
  ) {
    const [studentCourseCompletionState] = await dbInstance
      .select({
        chapterCount: enrolledLearnerChapterCountSql(),
        completedAt: studentCourses.completedAt,
      })
      .from(studentCourses)
      .leftJoin(courses, eq(courses.id, studentCourses.courseId))
      .where(and(eq(studentCourses.courseId, courseId), eq(studentCourses.studentId, studentId)));

    return studentCourseCompletionState;
  }

  async updateStudentCourseFinishedChapterCount(
    {
      studentId,
      courseId,
      finishedChapterCount,
    }: StudentCourseKey & { finishedChapterCount: number },
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(studentCourses)
      .set({ finishedChapterCount })
      .where(and(eq(studentCourses.studentId, studentId), eq(studentCourses.courseId, courseId)));
  }

  async updateCurrentLearningStateFinishedChapterCount(
    {
      studentId,
      courseId,
      finishedChapterCount,
    }: StudentCourseKey & { finishedChapterCount: number },
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseLearningStates)
      .set({ finishedChapterCount })
      .where(this.currentLearningStateCondition({ studentId, courseId }));
  }

  /** Learners whose stored progress can change when chapters are removed from the course. */
  async findEnrolledStudentIdsWithFinishedChapters(
    courseId: UUIDType,
    { afterStudentId, limit }: LearnerPageRequest,
    dbInstance: DatabasePg = this.db,
  ) {
    const students = await dbInstance
      .select({ studentId: studentCourses.studentId })
      .from(studentCourses)
      .innerJoin(users, eq(users.id, studentCourses.studentId))
      .where(
        and(
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          gt(studentCourses.finishedChapterCount, 0),
          isNull(users.deletedAt),
          this.afterStudentCondition(afterStudentId),
        ),
      )
      .orderBy(asc(studentCourses.studentId))
      .limit(limit);

    return students.map(({ studentId }) => studentId);
  }

  async updateLearningStateFinishedChapterCount(
    learningStateId: UUIDType,
    finishedChapterCount: number,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseLearningStates)
      .set({ finishedChapterCount })
      .where(eq(courseLearningStates.id, learningStateId));
  }

  /** Completes the enrollment only if it has not been completed before. */
  async markStudentCourseCompleted(
    studentCourseCompletion: StudentCourseCompletion,
    dbInstance: DatabasePg = this.db,
  ) {
    const [completedStudentCourse] = await dbInstance
      .update(studentCourses)
      .set(this.studentCourseCompletionValues(studentCourseCompletion))
      .where(
        and(
          this.enrolledStudentCourseCondition(studentCourseCompletion),
          isNull(studentCourses.completedAt),
        ),
      )
      .returning();

    return completedStudentCourse;
  }

  /** Completes the enrollment again, replacing an earlier completion after a repetition. */
  async replaceStudentCourseCompletion(
    studentCourseCompletion: StudentCourseCompletion,
    dbInstance: DatabasePg = this.db,
  ) {
    const [completedStudentCourse] = await dbInstance
      .update(studentCourses)
      .set(this.studentCourseCompletionValues(studentCourseCompletion))
      .where(this.enrolledStudentCourseCondition(studentCourseCompletion))
      .returning();

    return completedStudentCourse;
  }

  async markStudentCourseInProgress(
    {
      studentId,
      courseId,
      finishedChapterCount,
    }: StudentCourseKey & { finishedChapterCount: number },
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(studentCourses)
      .set({ progress: PROGRESS_STATUSES.IN_PROGRESS, finishedChapterCount, completedAt: null })
      .where(and(eq(studentCourses.studentId, studentId), eq(studentCourses.courseId, courseId)));
  }

  async reopenCurrentLearningState(
    {
      studentId,
      courseId,
      finishedChapterCount,
    }: StudentCourseKey & { finishedChapterCount: number },
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseLearningStates)
      .set({ completedAt: null, finishedChapterCount })
      .where(this.currentLearningStateCondition({ studentId, courseId }));
  }

  async findCourseHasCertificate(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [course] = await dbInstance
      .select({ hasCertificate: courses.hasCertificate })
      .from(courses)
      .where(eq(courses.id, courseId));

    return Boolean(course?.hasCertificate);
  }

  async findCourseCompletionDetails(
    { studentId, courseId }: StudentCourseKey,
    dbInstance: DatabasePg = this.db,
  ) {
    const [courseCompletionDetails] = await dbInstance
      .select({
        userName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        userFirstName: sql<string>`${users.firstName}`,
        userLastName: sql<string>`${users.lastName}`,
        userEmail: sql<string>`${users.email}`,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
        groupName: this.localizationService.getLocalizedSqlField(groups.name, undefined, groups),
        completedAt: sql<string>`${studentCourses.completedAt}`,
      })
      .from(studentCourses)
      .leftJoin(users, eq(studentCourses.studentId, users.id))
      .leftJoin(courses, eq(studentCourses.courseId, courses.id))
      .leftJoin(groupUsers, eq(users.id, groupUsers.userId))
      .leftJoin(groups, eq(groups.id, groupUsers.groupId))
      .where(
        and(this.enrolledStudentCourseCondition({ studentId, courseId }), isNull(users.deletedAt)),
      );

    return courseCompletionDetails;
  }

  private enrolledStudentCourseCondition({ studentId, courseId }: StudentCourseKey) {
    return and(
      eq(studentCourses.studentId, studentId),
      eq(studentCourses.courseId, courseId),
      eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
    );
  }

  private studentCourseCompletionValues({
    finishedChapterCount,
    language,
  }: StudentCourseCompletion) {
    return {
      progress: PROGRESS_STATUSES.COMPLETED,
      completedAt: sql`NOW()`,
      finishedChapterCount,
      courseCompletionMetadata: setJsonbField(
        studentCourses.courseCompletionMetadata,
        "completed_language",
        language,
      ),
    };
  }

  private afterStudentCondition(afterStudentId: UUIDType | null) {
    if (!afterStudentId) return undefined;

    return gt(studentCourses.studentId, afterStudentId);
  }

  private currentLearningStateCondition({ studentId, courseId }: StudentCourseKey) {
    return and(
      eq(courseLearningStates.courseId, courseId),
      eq(courseLearningStates.studentId, studentId),
      eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
    );
  }

  private chapterProgressConflictTarget() {
    return [
      studentChapterProgress.studentId,
      studentChapterProgress.chapterId,
      studentChapterProgress.courseId,
      studentChapterProgress.learningStateId,
    ];
  }
}
