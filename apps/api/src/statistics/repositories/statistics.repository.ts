import { Inject, Injectable } from "@nestjs/common";
import {
  ASSESSMENT_ATTEMPT_GRADING_STATUSES,
  ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES,
  COURSE_ENROLLMENT,
  DASHBOARD_DEADLINE_RISK_TYPES,
  DASHBOARD_DEADLINE_RISK_GROUP_SORT_FIELDS,
  DASHBOARD_DEADLINE_RISK_SORT_DIRECTIONS,
  DASHBOARD_DEADLINE_RISK_URGENCY_ORDERS,
  PERMISSIONS,
} from "@repo/shared";
import { and, asc, desc, eq, exists, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { userHasPermissionCondition } from "src/common/permissions/permission-sql.utils";
import {
  activeLearningState,
  currentLearningState,
} from "src/course-repetition/course-learning-state.sql";
import {
  learnerCourseVersionViewer,
  resolvedCourseVersionId,
} from "src/course-versions/course-version.sql";
import { LocalizationService } from "src/localization/localization.service";
import {
  chapters,
  courses,
  coursesSummaryStats,
  courseStudentsStats,
  groupCourses,
  groupManagerGroups,
  groups,
  groupUsers,
  lessons,
  assessments,
  assessmentAttempts,
  assessmentAttemptQuestionAnswers,
  assessmentQuestions,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
  users,
  userStatistics,
} from "src/storage/schema";
import { PROGRESS_STATUSES } from "src/utils/types/progress.type";

import type {
  DashboardDeadlineRiskType as SharedDashboardDeadlineRiskType,
  DashboardDeadlineRiskGroupSortField,
  DashboardDeadlineRiskSortDirection,
  DashboardDeadlineRiskUrgencyOrder,
  SupportedLanguages,
} from "@repo/shared";
import type { SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { UUIDType } from "src/common";
import type { NextLesson } from "src/lesson/lesson.schema";
import type {
  DashboardDeadlineRiskType,
  StatsByMonth,
  UserStatistic,
} from "src/statistics/schemas/userStats.schema";
import type * as schema from "src/storage/schema";

@Injectable()
export class StatisticsRepository {
  constructor(
    @Inject("DB") private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  private getManagedGroupCondition(
    managedByUserId: UUIDType | undefined,
    groupIdColumn: AnyPgColumn,
    tenantIdColumn: AnyPgColumn,
  ): SQL | undefined {
    if (!managedByUserId) return undefined;

    return exists(
      this.db
        .select({ id: groupManagerGroups.id })
        .from(groupManagerGroups)
        .where(
          and(
            eq(groupManagerGroups.managerUserId, managedByUserId),
            eq(groupManagerGroups.groupId, groupIdColumn),
            eq(groupManagerGroups.tenantId, tenantIdColumn),
          ),
        ),
    );
  }

  async getQuizStats(userId: UUIDType) {
    const [quizStatsResult] = await this.db
      .select({
        totalAttempts: sql<number>`COUNT(DISTINCT ${assessmentAttempts.id}) :: INTEGER`,
        totalCorrectAnswers: sql<number>`COALESCE(SUM(CASE
          WHEN ${assessmentAttempts.hasQuestionLevelAnswers}
            THEN CASE WHEN ${assessmentAttemptQuestionAnswers.awardedPoints} >= ${assessmentQuestions.maximumPoints} THEN 1 ELSE 0 END
          ELSE ${assessmentAttempts.awardedPoints}
        END), 0)::INTEGER`,
        totalWrongAnswers: sql<number>`COALESCE(SUM(CASE
          WHEN ${assessmentAttempts.hasQuestionLevelAnswers}
            THEN CASE WHEN COALESCE(${assessmentAttemptQuestionAnswers.awardedPoints}, 0) < COALESCE(${assessmentQuestions.maximumPoints}, 1) THEN 1 ELSE 0 END
          ELSE ${assessmentAttempts.availablePoints} - COALESCE(${assessmentAttempts.awardedPoints}, 0)
        END), 0)::INTEGER`,
        totalQuestions: sql<number>`COALESCE(SUM(CASE
          WHEN ${assessmentAttempts.hasQuestionLevelAnswers}
            THEN CASE WHEN ${assessmentAttemptQuestionAnswers.id} IS NULL THEN 0 ELSE 1 END
          ELSE ${assessmentAttempts.availablePoints}
        END), 0)::INTEGER`,
        averageScore: sql<number>`COALESCE(ROUND(AVG(${assessmentAttempts.scorePercentage}), 2), 0) :: INTEGER`,
        uniqueQuizzesTaken: sql<number>`COALESCE(COUNT(DISTINCT ${assessments.lessonId}), 0) :: INTEGER`,
      })
      .from(assessmentAttempts)
      .innerJoin(assessments, eq(assessmentAttempts.assessmentId, assessments.id))
      .leftJoin(
        assessmentAttemptQuestionAnswers,
        eq(assessmentAttemptQuestionAnswers.attemptId, assessmentAttempts.id),
      )
      .leftJoin(
        assessmentQuestions,
        eq(assessmentQuestions.id, assessmentAttemptQuestionAnswers.questionId),
      )
      .where(
        and(
          eq(assessmentAttempts.learnerId, userId),
          eq(assessmentAttempts.submissionStatus, ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES.SUBMITTED),
          eq(assessmentAttempts.gradingStatus, ASSESSMENT_ATTEMPT_GRADING_STATUSES.GRADED),
          currentLearningState(assessmentAttempts.learningStateId),
        ),
      );

    return quizStatsResult;
  }

  async getCoursesStatsByMonth(userId: UUIDType): Promise<StatsByMonth[]> {
    return this.db.execute(sql`
      WITH completed_courses AS (
        SELECT
          date_trunc('month', ${studentCourses.completedAt}) AS "month",
          COUNT(*)::INTEGER AS "completed_courses_count"
        FROM
          ${studentCourses}
        WHERE
        ${studentCourses.studentId} = ${userId}
          AND ${studentCourses.completedAt} IS NOT NULL
          AND ${studentCourses.completedAt} >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'

        GROUP BY
          date_trunc('month', ${studentCourses.completedAt})
      ),
      month_stats AS (
        SELECT
          to_char(date_trunc('month', ${studentCourses.createdAt}), 'YYYY-MM') AS month,
          COUNT(DISTINCT ${studentCourses.courseId})::INTEGER AS started,
          (CASE WHEN completed_courses.completed_courses_count IS NOT NULL THEN completed_courses.completed_courses_count ELSE 0 END)::INTEGER AS completed
        FROM
        ${studentCourses}
          LEFT JOIN completed_courses ON date_trunc('month', ${studentCourses.createdAt}) = completed_courses.month
        WHERE
        ${studentCourses.studentId} = ${userId}
          AND ${studentCourses.createdAt} >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'
        GROUP BY
          date_trunc('month', ${studentCourses.createdAt}), completed_courses.month, completed_courses.completed_courses_count
        ORDER BY
          date_trunc('month', ${studentCourses.createdAt})
      )
      SELECT
        month_stats.month AS month,
        month_stats.started AS started,
        month_stats.completed AS completed,
        COALESCE(ROUND((month_stats.completed::NUMERIC / NULLIF(month_stats.started::NUMERIC, 0)) * 100, 2), 0)::INTEGER AS "completionRate"
      FROM
        month_stats
    `);
  }

  async getLessonsStatsByMonth(userId: UUIDType): Promise<StatsByMonth[]> {
    return this.db.execute(sql`
      WITH completed_lessons AS (
        SELECT
          date_trunc('month',
              ${studentChapterProgress.completedAt}) AS month,
          COUNT(${studentChapterProgress.id}) AS completed_lessons_count
        FROM
          ${studentChapterProgress}
        WHERE
          ${studentChapterProgress.studentId} = ${userId}
          AND ${studentChapterProgress.completedAt} IS NOT NULL
          AND ${studentChapterProgress.completedAt} >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'
        GROUP BY
          date_trunc('month',
            ${studentChapterProgress.completedAt})
      ),
      month_stats AS (
        SELECT
          to_char(date_trunc('month', ${studentChapterProgress.createdAt}), 'YYYY-MM') AS month,
          COUNT(DISTINCT ${studentChapterProgress.chapterId})::INTEGER AS started,
          (CASE WHEN completed_lessons.month IS NOT NULL THEN completed_lessons.completed_lessons_count ELSE 0 END)::INTEGER AS completed
        FROM
          ${studentChapterProgress}
          LEFT JOIN ${lessons} ON ${studentChapterProgress.chapterId} = ${lessons.id}
          LEFT JOIN completed_lessons ON date_trunc('month', ${studentChapterProgress.createdAt}) = completed_lessons.month
        WHERE
          ${studentChapterProgress.studentId} = ${userId}
          AND ${studentChapterProgress.createdAt} >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'
        GROUP BY
          date_trunc('month', ${studentChapterProgress.createdAt}), completed_lessons.month, completed_lessons.completed_lessons_count
        ORDER BY
          date_trunc('month', ${studentChapterProgress.createdAt})
      )
      SELECT
        month_stats.month AS month,
        month_stats.started AS started,
        month_stats.completed AS completed,
        COALESCE(ROUND((month_stats.completed::NUMERIC / NULLIF(month_stats.started::NUMERIC, 0)) * 100, 2), 0)::INTEGER AS "completionRate"
      FROM
        month_stats
      `);
  }

  async getActivityStats(userId: UUIDType) {
    const [result] = await this.db
      .select({
        currentStreak: userStatistics.currentStreak,
        longestStreak: userStatistics.longestStreak,
        lastActivityDate: userStatistics.lastActivityDate,
        activityHistory: userStatistics.activityHistory,
      })
      .from(userStatistics)
      .where(eq(userStatistics.userId, userId));
    return result;
  }

  async getFiveMostPopularCourses(userId?: UUIDType, language?: SupportedLanguages) {
    return this.db
      .select({
        courseName: this.localizationService.getLocalizedSqlField(courses.title, language),
        studentCount: sql<number>`${coursesSummaryStats.freePurchasedCount} + ${coursesSummaryStats.paidPurchasedCount}`,
      })
      .from(coursesSummaryStats)
      .innerJoin(courses, eq(coursesSummaryStats.courseId, courses.id))
      .where(userId ? eq(courses.authorId, userId) : undefined)
      .orderBy(
        sql`${coursesSummaryStats.freePurchasedCount} + ${coursesSummaryStats.paidPurchasedCount} DESC`,
      )
      .limit(5);
  }

  async getTotalCoursesCompletion(userId?: UUIDType) {
    return this.db
      .select({
        totalCoursesCompletion: sql<number>`COALESCE(SUM(${coursesSummaryStats.completedCourseStudentCount}), 0)::INTEGER`,
        totalCourses: sql<number>`COALESCE(SUM(${coursesSummaryStats.freePurchasedCount} + ${coursesSummaryStats.paidPurchasedCount}), 0)::INTEGER`,
        completionPercentage: sql<number>`COALESCE((SUM(${coursesSummaryStats.completedCourseStudentCount})::DECIMAL / NULLIF(SUM(${coursesSummaryStats.freePurchasedCount} + ${coursesSummaryStats.paidPurchasedCount}), 0) * 100), 0)::INTEGER`,
      })
      .from(coursesSummaryStats)
      .where(userId ? eq(coursesSummaryStats.authorId, userId) : undefined);
  }

  async getDashboardTrainingCompletion(ownerUserId?: UUIDType, learnerScope?: SQL) {
    const [result] = await this.db
      .select({
        completed: sql<number>`COUNT(*) FILTER (WHERE ${studentCourses.progress} = ${PROGRESS_STATUSES.COMPLETED})::INTEGER`,
        inProgress: sql<number>`COUNT(*) FILTER (WHERE ${studentCourses.progress} = ${PROGRESS_STATUSES.IN_PROGRESS})::INTEGER`,
        notStarted: sql<number>`COUNT(*) FILTER (WHERE ${studentCourses.progress} = ${PROGRESS_STATUSES.NOT_STARTED})::INTEGER`,
        total: sql<number>`COUNT(*)::INTEGER`,
      })
      .from(studentCourses)
      .innerJoin(courses, eq(courses.id, studentCourses.courseId))
      .innerJoin(users, and(eq(users.id, studentCourses.studentId), isNull(users.deletedAt)))
      .where(
        and(
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          ownerUserId ? eq(courses.authorId, ownerUserId) : undefined,
          learnerScope,
        ),
      );

    return result;
  }

  async getDashboardIncompleteCourses(
    ownerUserId: UUIDType | undefined,
    language: SupportedLanguages,
    learnerScope?: SQL,
  ) {
    return this.db
      .select({
        id: courses.id,
        title: this.localizationService.getLocalizedSqlField(courses.title, language),
        completed: sql<number>`COUNT(*) FILTER (WHERE ${studentCourses.progress} = ${PROGRESS_STATUSES.COMPLETED})::INTEGER`,
        inProgress: sql<number>`COUNT(*) FILTER (WHERE ${studentCourses.progress} = ${PROGRESS_STATUSES.IN_PROGRESS})::INTEGER`,
        notStarted: sql<number>`COUNT(*) FILTER (WHERE ${studentCourses.progress} = ${PROGRESS_STATUSES.NOT_STARTED})::INTEGER`,
        total: sql<number>`COUNT(*)::INTEGER`,
        overdue: sql<number>`COUNT(*) FILTER (
          WHERE ${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}
            AND ${groupCourses.isMandatory} = TRUE
            AND ${groupCourses.dueDate} < NOW()
        )::INTEGER`,
      })
      .from(studentCourses)
      .innerJoin(courses, eq(courses.id, studentCourses.courseId))
      .innerJoin(users, and(eq(users.id, studentCourses.studentId), isNull(users.deletedAt)))
      .leftJoin(
        groupCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupCourses.groupId, studentCourses.enrolledByGroupId),
        ),
      )
      .where(
        and(
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          ownerUserId ? eq(courses.authorId, ownerUserId) : undefined,
          learnerScope,
        ),
      )
      .groupBy(courses.id, courses.title)
      .having(
        sql`COUNT(*) FILTER (WHERE ${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}) > 0`,
      )
      .orderBy(
        desc(
          sql`COUNT(*) FILTER (WHERE ${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED})`,
        ),
        desc(
          sql`COUNT(*) FILTER (WHERE ${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED})::DECIMAL / COUNT(*)`,
        ),
        desc(sql`COUNT(*) FILTER (
          WHERE ${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}
            AND ${groupCourses.isMandatory} = TRUE
            AND ${groupCourses.dueDate} < NOW()
        )`),
      );
  }

  async getDashboardDeadlineRiskCounts(ownerUserId?: UUIDType, learnerScope?: SQL) {
    const [result] = await this.db
      .select({
        overdueCount: sql<number>`COUNT(*) FILTER (
          WHERE ${groupCourses.dueDate} < NOW()
        )::INTEGER`,
        dueSoonCount: sql<number>`COUNT(*) FILTER (
          WHERE ${groupCourses.dueDate} >= NOW()
            AND ${groupCourses.dueDate} < NOW() + INTERVAL '7 days'
        )::INTEGER`,
      })
      .from(studentCourses)
      .innerJoin(courses, eq(courses.id, studentCourses.courseId))
      .innerJoin(users, and(eq(users.id, studentCourses.studentId), isNull(users.deletedAt)))
      .innerJoin(
        groupCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupCourses.groupId, studentCourses.enrolledByGroupId),
        ),
      )
      .where(
        and(
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          sql`${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}`,
          eq(groupCourses.isMandatory, true),
          sql`${groupCourses.dueDate} IS NOT NULL`,
          sql`${groupCourses.dueDate} < NOW() + INTERVAL '7 days'`,
          ownerUserId ? eq(courses.authorId, ownerUserId) : undefined,
          learnerScope,
        ),
      );

    return result;
  }

  async getDashboardDeadlineRisks(
    ownerUserId: UUIDType | undefined,
    language: SupportedLanguages,
    riskType: DashboardDeadlineRiskType,
    page: number,
    perPage: number,
    learnerScope?: SQL,
    managedByUserId?: UUIDType,
  ) {
    const riskCondition =
      riskType === DASHBOARD_DEADLINE_RISK_TYPES.OVERDUE
        ? sql`${groupCourses.dueDate} < NOW()`
        : and(
            sql`${groupCourses.dueDate} >= NOW()`,
            sql`${groupCourses.dueDate} < NOW() + INTERVAL '7 days'`,
          );
    const managedGroupCondition = this.getManagedGroupCondition(
      managedByUserId,
      groupCourses.groupId,
      groupCourses.tenantId,
    );
    const commonCondition = and(
      eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
      sql`${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}`,
      eq(groupCourses.isMandatory, true),
      sql`${groupCourses.dueDate} IS NOT NULL`,
      riskCondition,
      ownerUserId ? eq(courses.authorId, ownerUserId) : undefined,
      learnerScope,
      managedGroupCondition,
    );
    const rowsQuery = this.db
      .select({
        courseId: courses.id,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        studentId: users.id,
        studentName: sql<string>`TRIM(CONCAT(${users.firstName}, ' ', ${users.lastName}))`,
        dueDate: sql<string>`${groupCourses.dueDate}::TEXT`,
      })
      .from(studentCourses)
      .innerJoin(courses, eq(courses.id, studentCourses.courseId))
      .innerJoin(users, and(eq(users.id, studentCourses.studentId), isNull(users.deletedAt)))
      .innerJoin(
        groupCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupCourses.groupId, studentCourses.enrolledByGroupId),
        ),
      )
      .where(commonCondition)
      .orderBy(groupCourses.dueDate)
      .limit(perPage)
      .offset((page - 1) * perPage);
    const totalQuery = this.db
      .select({ count: sql<number>`COUNT(*)::INTEGER` })
      .from(studentCourses)
      .innerJoin(courses, eq(courses.id, studentCourses.courseId))
      .innerJoin(users, and(eq(users.id, studentCourses.studentId), isNull(users.deletedAt)))
      .innerJoin(
        groupCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupCourses.groupId, studentCourses.enrolledByGroupId),
        ),
      )
      .where(commonCondition);
    const [rows, [total]] = await Promise.all([rowsQuery, totalQuery]);

    return { rows, totalItems: total?.count ?? 0 };
  }

  async getDashboardDeadlineRiskCourseSummaries(
    ownerUserId: UUIDType | undefined,
    language: SupportedLanguages,
    urgencyOrder: DashboardDeadlineRiskUrgencyOrder,
    page: number,
    perPage: number,
    learnerScope?: SQL,
  ) {
    const overdueCondition = sql`${groupCourses.dueDate} < NOW()`;
    const dueSoonCondition = and(
      sql`${groupCourses.dueDate} >= NOW()`,
      sql`${groupCourses.dueDate} < NOW() + INTERVAL '7 days'`,
    );
    const commonCondition = and(
      eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
      sql`${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}`,
      eq(groupCourses.isMandatory, true),
      sql`${groupCourses.dueDate} IS NOT NULL`,
      sql`${groupCourses.dueDate} < NOW() + INTERVAL '7 days'`,
      ownerUserId ? eq(courses.authorId, ownerUserId) : undefined,
      learnerScope,
    );
    const urgencyRank = sql`CASE WHEN COUNT(*) FILTER (WHERE ${overdueCondition}) > 0 THEN ${
      urgencyOrder === DASHBOARD_DEADLINE_RISK_URGENCY_ORDERS.MOST_URGENT ? 0 : 1
    } ELSE ${urgencyOrder === DASHBOARD_DEADLINE_RISK_URGENCY_ORDERS.MOST_URGENT ? 1 : 0} END`;
    const query = this.db
      .select({
        id: courses.id,
        title: this.localizationService.getLocalizedSqlField(courses.title, language),
        thumbnailUrl: courses.thumbnailS3Key,
        overdueCount: sql<number>`COUNT(DISTINCT ${users.id}) FILTER (WHERE ${overdueCondition})::INTEGER`,
        dueSoonCount: sql<number>`COUNT(DISTINCT ${users.id}) FILTER (WHERE ${dueSoonCondition})::INTEGER`,
        nearestDueDate: sql<string>`MIN(${groupCourses.dueDate})::TEXT`,
        urgency: sql<SharedDashboardDeadlineRiskType>`CASE WHEN COUNT(*) FILTER (WHERE ${overdueCondition}) > 0 THEN 'overdue' ELSE 'dueSoon' END`,
      })
      .from(groupCourses)
      .innerJoin(courses, eq(courses.id, groupCourses.courseId))
      .innerJoin(groupUsers, eq(groupUsers.groupId, groupCourses.groupId))
      .innerJoin(
        studentCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupUsers.userId, studentCourses.studentId),
        ),
      )
      .innerJoin(users, and(eq(users.id, groupUsers.userId), isNull(users.deletedAt)))
      .where(commonCondition)
      .groupBy(courses.id, courses.title, courses.thumbnailS3Key)
      .orderBy(urgencyRank, asc(sql`MIN(${groupCourses.dueDate})`), asc(courses.id))
      .limit(perPage)
      .offset((page - 1) * perPage);
    const totalQuery = this.db
      .select({ count: sql<number>`COUNT(DISTINCT ${courses.id})::INTEGER` })
      .from(groupCourses)
      .innerJoin(courses, eq(courses.id, groupCourses.courseId))
      .innerJoin(groupUsers, eq(groupUsers.groupId, groupCourses.groupId))
      .innerJoin(
        studentCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupUsers.userId, studentCourses.studentId),
        ),
      )
      .innerJoin(users, and(eq(users.id, groupUsers.userId), isNull(users.deletedAt)))
      .where(commonCondition);
    const [data, [total]] = await Promise.all([query, totalQuery]);
    return { data, totalItems: total?.count ?? 0 };
  }

  async getDashboardDeadlineRiskGroups(
    ownerUserId: UUIDType | undefined,
    courseId: UUIDType,
    language: SupportedLanguages,
    urgency: SharedDashboardDeadlineRiskType | undefined,
    search: string | undefined,
    sortBy: DashboardDeadlineRiskGroupSortField,
    sortDirection: DashboardDeadlineRiskSortDirection,
    page: number,
    perPage: number,
    learnerScope?: SQL,
    managedByUserId?: UUIDType,
  ) {
    const localizedGroupName = this.localizationService.getLocalizedSqlField(
      groups.name,
      language,
      groups,
    );
    const studentName = sql<string>`TRIM(CONCAT(${users.firstName}, ' ', ${users.lastName}))`;
    const managedGroupCondition = this.getManagedGroupCondition(
      managedByUserId,
      groupCourses.groupId,
      groupCourses.tenantId,
    );
    const commonCondition = and(
      eq(courses.id, courseId),
      eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
      sql`${studentCourses.progress} != ${PROGRESS_STATUSES.COMPLETED}`,
      eq(groupCourses.isMandatory, true),
      sql`${groupCourses.dueDate} IS NOT NULL`,
      sql`${groupCourses.dueDate} < NOW() + INTERVAL '7 days'`,
      urgency === DASHBOARD_DEADLINE_RISK_TYPES.OVERDUE
        ? sql`${groupCourses.dueDate} < NOW()`
        : undefined,
      urgency === DASHBOARD_DEADLINE_RISK_TYPES.DUE_SOON
        ? sql`${groupCourses.dueDate} >= NOW()`
        : undefined,
      search
        ? or(
            sql`${localizedGroupName} ILIKE ${`%${search}%`}`,
            sql`${studentName} ILIKE ${`%${search}%`}`,
          )
        : undefined,
      ownerUserId ? eq(courses.authorId, ownerUserId) : undefined,
      learnerScope,
      managedGroupCondition,
    );
    const urgencySort = sql<number>`CASE WHEN ${groupCourses.dueDate} < NOW() THEN 0 ELSE 1 END`;
    let sortExpression: SQL = sql`${groupCourses.dueDate}`;
    switch (sortBy) {
      case DASHBOARD_DEADLINE_RISK_GROUP_SORT_FIELDS.NAME:
        sortExpression = localizedGroupName;
        break;
      case DASHBOARD_DEADLINE_RISK_GROUP_SORT_FIELDS.URGENCY:
        sortExpression = urgencySort;
        break;
      case DASHBOARD_DEADLINE_RISK_GROUP_SORT_FIELDS.STUDENT_COUNT:
        sortExpression = sql<number>`COUNT(DISTINCT ${users.id})`;
        break;
      case DASHBOARD_DEADLINE_RISK_GROUP_SORT_FIELDS.DUE_DATE:
      default:
        sortExpression = sql`${groupCourses.dueDate}`;
        break;
    }
    const orderedExpression =
      sortDirection === DASHBOARD_DEADLINE_RISK_SORT_DIRECTIONS.DESC
        ? desc(sortExpression)
        : asc(sortExpression);
    const query = this.db
      .select({
        id: groups.id,
        name: localizedGroupName,
        dueDate: sql<string>`${groupCourses.dueDate}::TEXT`,
        urgency: sql<SharedDashboardDeadlineRiskType>`CASE WHEN ${groupCourses.dueDate} < NOW() THEN 'overdue' ELSE 'dueSoon' END`,
        studentCount: sql<number>`COUNT(DISTINCT ${users.id})::INTEGER`,
        students: sql<
          Array<{ id: string; name: string }>
        >`jsonb_agg(DISTINCT jsonb_build_object('id', ${users.id}, 'name', ${studentName}))`,
      })
      .from(groupCourses)
      .innerJoin(courses, eq(courses.id, groupCourses.courseId))
      .innerJoin(groups, eq(groups.id, groupCourses.groupId))
      .innerJoin(groupUsers, eq(groupUsers.groupId, groupCourses.groupId))
      .innerJoin(
        studentCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupUsers.userId, studentCourses.studentId),
        ),
      )
      .innerJoin(users, and(eq(users.id, groupUsers.userId), isNull(users.deletedAt)))
      .where(commonCondition)
      .groupBy(groups.id, groupCourses.id)
      .orderBy(orderedExpression, asc(groups.id))
      .limit(perPage)
      .offset((page - 1) * perPage);
    const totalQuery = this.db
      .select({ count: sql<number>`COUNT(DISTINCT ${groupCourses.id})::INTEGER` })
      .from(groupCourses)
      .innerJoin(courses, eq(courses.id, groupCourses.courseId))
      .innerJoin(groups, eq(groups.id, groupCourses.groupId))
      .innerJoin(groupUsers, eq(groupUsers.groupId, groupCourses.groupId))
      .innerJoin(
        studentCourses,
        and(
          eq(groupCourses.courseId, studentCourses.courseId),
          eq(groupUsers.userId, studentCourses.studentId),
        ),
      )
      .innerJoin(users, and(eq(users.id, groupUsers.userId), isNull(users.deletedAt)))
      .where(commonCondition);
    const [data, [total]] = await Promise.all([query, totalQuery]);
    return { data, totalItems: total?.count ?? 0 };
  }

  async getConversionAfterFreemiumLesson(userId?: UUIDType) {
    return this.db
      .select({
        purchasedCourses: sql<number>`COALESCE(SUM(${coursesSummaryStats.paidPurchasedAfterFreemiumCount}), 0)::INTEGER`,
        remainedOnFreemium: sql<number>`COALESCE(SUM(${coursesSummaryStats.completedFreemiumStudentCount} - ${coursesSummaryStats.paidPurchasedAfterFreemiumCount}), 0)::INTEGER`,
        conversionPercentage: sql<number>`COALESCE(SUM(${coursesSummaryStats.paidPurchasedAfterFreemiumCount})::DECIMAL / NULLIF(SUM(${coursesSummaryStats.completedFreemiumStudentCount}), 0) * 100, 0)::INTEGER`,
      })
      .from(coursesSummaryStats)
      .where(userId ? eq(coursesSummaryStats.authorId, userId) : undefined);
  }

  async getCourseStudentsStats(userId?: UUIDType) {
    return this.db
      .select({
        month: sql<string>`${courseStudentsStats.year} || '-' || ${courseStudentsStats.month}+1`,
        newStudentsCount: sql<number>`SUM(${courseStudentsStats.newStudentsCount})::INTEGER`,
      })
      .from(courseStudentsStats)
      .where(userId ? eq(courseStudentsStats.authorId, userId) : undefined)
      .groupBy(courseStudentsStats.month, courseStudentsStats.year)
      .orderBy(desc(courseStudentsStats.month), desc(courseStudentsStats.year))
      .limit(12);
  }

  async getAvgQuizScore(userId?: UUIDType) {
    return this.db
      .select({
        correctAnswersCount: sql<number>`COALESCE(SUM(CASE
          WHEN ${assessmentAttempts.hasQuestionLevelAnswers}
            THEN CASE WHEN ${assessmentAttemptQuestionAnswers.awardedPoints} >= ${assessmentQuestions.maximumPoints} THEN 1 ELSE 0 END
          ELSE ${assessmentAttempts.awardedPoints}
        END), 0)::INTEGER`,
        wrongAnswersCount: sql<number>`COALESCE(SUM(CASE
          WHEN ${assessmentAttempts.hasQuestionLevelAnswers}
            THEN CASE WHEN COALESCE(${assessmentAttemptQuestionAnswers.awardedPoints}, 0) < COALESCE(${assessmentQuestions.maximumPoints}, 1) THEN 1 ELSE 0 END
          ELSE ${assessmentAttempts.availablePoints} - COALESCE(${assessmentAttempts.awardedPoints}, 0)
        END), 0)::INTEGER`,
      })
      .from(assessmentAttempts)
      .innerJoin(assessments, eq(assessmentAttempts.assessmentId, assessments.id))
      .innerJoin(lessons, eq(assessments.lessonId, lessons.id))
      .innerJoin(chapters, eq(lessons.chapterId, chapters.id))
      .innerJoin(courses, eq(chapters.courseId, courses.id))
      .leftJoin(
        assessmentAttemptQuestionAnswers,
        eq(assessmentAttemptQuestionAnswers.attemptId, assessmentAttempts.id),
      )
      .leftJoin(
        assessmentQuestions,
        eq(assessmentQuestions.id, assessmentAttemptQuestionAnswers.questionId),
      )
      .where(
        and(
          eq(assessmentAttempts.submissionStatus, ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES.SUBMITTED),
          eq(assessmentAttempts.gradingStatus, ASSESSMENT_ATTEMPT_GRADING_STATUSES.GRADED),
          userId ? eq(courses.authorId, userId) : undefined,
        ),
      );
  }

  async upsertUserStatistic(userId: UUIDType, upsertUserStatistic: UserStatistic) {
    await this.db
      .insert(userStatistics)
      .values({
        userId,
        ...upsertUserStatistic,
      })
      .onConflictDoUpdate({
        target: userStatistics.userId,
        set: {
          ...upsertUserStatistic,
        },
      });
  }

  async updateFreePurchasedCoursesStats(
    courseId: UUIDType,
    trx?: PostgresJsDatabase<typeof schema>,
  ) {
    const dbInstance = trx ?? this.db;

    return dbInstance
      .update(coursesSummaryStats)
      .set({
        freePurchasedCount: sql<number>`${coursesSummaryStats.freePurchasedCount} + 1`,
      })
      .where(eq(coursesSummaryStats.courseId, courseId));
  }

  async updatePaidPurchasedCoursesStats(
    courseId: UUIDType,
    trx?: PostgresJsDatabase<typeof schema>,
  ) {
    const dbInstance = trx ?? this.db;

    return dbInstance
      .update(coursesSummaryStats)
      .set({
        paidPurchasedCount: sql<number>`${coursesSummaryStats.paidPurchasedCount} + 1`,
      })
      .where(eq(coursesSummaryStats.courseId, courseId));
  }

  async updatePaidPurchasedAfterFreemiumCoursesStats(
    courseId: UUIDType,
    trx?: PostgresJsDatabase<typeof schema>,
  ) {
    const dbInstance = trx ?? this.db;

    return dbInstance
      .update(coursesSummaryStats)
      .set({
        paidPurchasedCount: sql<number>`${coursesSummaryStats.paidPurchasedCount} + 1`,
        paidPurchasedAfterFreemiumCount: sql<number>`${coursesSummaryStats.paidPurchasedAfterFreemiumCount} + 1`,
      })
      .where(eq(coursesSummaryStats.courseId, courseId));
  }

  async updateCompletedAsFreemiumCoursesStats(
    courseId: UUIDType,
    trx?: PostgresJsDatabase<typeof schema>,
  ) {
    const dbInstance = trx ?? this.db;

    return dbInstance
      .update(coursesSummaryStats)
      .set({
        completedFreemiumStudentCount: sql<number>`${coursesSummaryStats.completedFreemiumStudentCount} + 1`,
      })
      .where(eq(coursesSummaryStats.courseId, courseId));
  }

  async calculateCoursesStudentsStats(startDate: string, endDate: string) {
    return this.db
      .select({
        courseId: studentCourses.courseId,
        newStudentsCount: sql<number>`COUNT(*)`,
      })
      .from(studentCourses)
      .where(
        and(
          gte(studentCourses.createdAt, sql`${startDate}::TIMESTAMP`),
          lt(studentCourses.createdAt, sql`${endDate}::TIMESTAMP`),
        ),
      )
      .groupBy(studentCourses.courseId);
  }

  async getNextLessonForStudent(
    studentId: UUIDType,
    language: SupportedLanguages,
  ): Promise<NextLesson> {
    const [lesson] = (await this.db.execute(sql`
      WITH user_courses AS (
        SELECT course_id
        FROM student_courses
        WHERE student_id = ${studentId}
      ),
           last_completed_lesson AS (
             SELECT
               slp.student_id,
               slp.lesson_id,
               slp.chapter_id,
               c.course_id,
               c.course_version_id
             FROM student_lesson_progress slp
                    JOIN chapters c ON slp.chapter_id = c.id
             WHERE slp.completed_at IS NOT NULL
               AND ${activeLearningState(
                 sql.raw("slp.learning_state_id"),
               )} AND slp.student_id = ${studentId}
             ORDER BY slp.completed_at DESC
        LIMIT 1
        ),
        next_lesson_in_current_course AS (
      SELECT
        l.id AS lesson_id,
        l.chapter_id,
        c.course_id
      FROM lessons l
        JOIN chapters c ON l.chapter_id = c.id
        JOIN last_completed_lesson lcl ON c.course_version_id = lcl.course_version_id
        LEFT JOIN student_lesson_progress slp ON slp.lesson_id = l.id
        AND ${activeLearningState(
          sql.raw("slp.learning_state_id"),
        )} AND slp.student_id = ${studentId}
      WHERE (c.display_order > (SELECT c2.display_order FROM chapters c2 WHERE c2.id = lcl.chapter_id)
         OR (c.id = lcl.chapter_id AND l.display_order > (SELECT l2.display_order FROM lessons l2 WHERE l2.id = lcl.lesson_id)))
        AND slp.completed_at IS NULL
      ORDER BY c.display_order, l.display_order
        LIMIT 1
        ),
        next_lesson_in_other_courses AS (
      SELECT
        l.id AS lesson_id,
        l.chapter_id,
        c.course_id
      FROM lessons l
        JOIN chapters c ON l.chapter_id = c.id
        JOIN user_courses uc ON c.course_id = uc.course_id
          AND c.course_version_id = ${resolvedCourseVersionId(
            sql.raw("c.course_id"),
            learnerCourseVersionViewer(studentId),
          )}
        LEFT JOIN student_lesson_progress slp ON slp.lesson_id = l.id
        AND ${activeLearningState(
          sql.raw("slp.learning_state_id"),
        )} AND slp.student_id = ${studentId}
      WHERE slp.completed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM last_completed_lesson lcl WHERE lcl.course_id = c.course_id)
      ORDER BY c.course_id, c.display_order, l.display_order
        LIMIT 1
        ),
        next_lesson AS (
      SELECT * FROM next_lesson_in_current_course
      UNION ALL
      SELECT * FROM next_lesson_in_other_courses
      WHERE NOT EXISTS (SELECT 1 FROM next_lesson_in_current_course)
        LIMIT 1
      )
      SELECT
        courses.id AS "courseId",
        ${this.localizationService.getLocalizedSqlField(courses.title, language)} AS "courseTitle",
        ${this.localizationService.getLocalizedSqlField(
          courses.description,
          language,
        )} AS "courseDescription",
        courses.thumbnail_s3_key AS "courseThumbnail",
        nl.lesson_id AS "lessonId",
        ${this.localizationService.getLocalizedSqlField(
          chapters.title,
          language,
        )} AS "chapterTitle",
        CASE
          WHEN scp.completed_at IS NOT NULL THEN ${PROGRESS_STATUSES.COMPLETED}
          WHEN scp.completed_lesson_count > 0 THEN ${PROGRESS_STATUSES.IN_PROGRESS}
          ELSE ${PROGRESS_STATUSES.NOT_STARTED}
          END AS "chapterProgress",
        COALESCE(scp.completed_lesson_count, 0) AS "completedLessonCount",
        chapters.lesson_count AS "lessonCount",
        chapters.display_order AS "chapterDisplayOrder"
      FROM next_lesson nl
      JOIN courses ON nl.course_id = courses.id
      JOIN chapters ON nl.chapter_id = chapters.id
      JOIN student_courses sc ON sc.course_id = courses.id AND sc.student_id = ${studentId}
      LEFT JOIN student_chapter_progress scp ON chapters.id = scp.chapter_id
        AND scp.student_id = ${studentId}
        AND ${activeLearningState(sql.raw("scp.learning_state_id"))}
      WHERE sc.status = ${COURSE_ENROLLMENT.ENROLLED};
    `)) as unknown as NextLesson[];

    if (!lesson) return null;

    return lesson;
  }

  async getMostRecentCourseForStudents(studentIds: UUIDType[], language?: SupportedLanguages) {
    if (!studentIds.length) return [];
    return this.db
      .selectDistinctOn([studentLessonProgress.studentId], {
        studentId: studentLessonProgress.studentId,
        courseId: courses.id,
        courseName: this.localizationService.getLocalizedSqlField(courses.title, language),
      })
      .from(studentLessonProgress)
      .innerJoin(chapters, eq(chapters.id, studentLessonProgress.chapterId))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .innerJoin(
        studentCourses,
        and(inArray(studentCourses.studentId, studentIds), eq(studentCourses.courseId, courses.id)),
      )
      .where(
        and(
          isNull(studentLessonProgress.completedAt),
          inArray(studentLessonProgress.studentId, studentIds),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
        ),
      )
      .orderBy(studentLessonProgress.studentId, desc(studentLessonProgress.createdAt));
  }
  async getInactiveStudents(inactivityDays: number) {
    const hasProgressPermission = userHasPermissionCondition(
      this.db,
      users.id,
      users.tenantId,
      PERMISSIONS.LEARNING_PROGRESS_UPDATE,
    );

    return this.db
      .select({ userId: users.id, name: users.firstName, email: users.email })
      .from(userStatistics)
      .innerJoin(users, eq(userStatistics.userId, users.id))
      .where(
        and(
          hasProgressPermission,
          eq(
            sql`DATE(${userStatistics.lastActivityDate})`,
            sql`CURRENT_DATE - (${inactivityDays}::INTEGER * INTERVAL '1 day')`,
          ),
        ),
      );
  }
}
