import { Inject, Injectable } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { coursesSummaryStats, studentCourses } from "src/storage/schema";

import type { StudentEnrollmentStatistics } from "src/user/types/user-persistence.types";

@Injectable()
export class UserCourseStatisticsRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async findStudentEnrollmentStatistics(
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ): Promise<StudentEnrollmentStatistics[]> {
    return dbInstance
      .select({
        courseId: studentCourses.courseId,
        courseCompleted: sql<boolean>`CASE WHEN ${studentCourses.completedAt} IS NOT NULL THEN TRUE ELSE FALSE END`,
        isPaid: sql<boolean>`CASE WHEN ${studentCourses.paymentId} IS NOT NULL THEN TRUE ELSE FALSE END`,
      })
      .from(studentCourses)
      .where(eq(studentCourses.studentId, studentId));
  }

  async removeEnrollmentFromCourseSummary(
    { courseId, courseCompleted, isPaid }: StudentEnrollmentStatistics,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(coursesSummaryStats)
      .set({
        completedCourseStudentCount: sql`CASE WHEN ${courseCompleted} THEN ${coursesSummaryStats.completedCourseStudentCount} - 1 ELSE ${coursesSummaryStats.completedCourseStudentCount} END`,
        freePurchasedCount: sql`CASE WHEN ${isPaid} THEN ${coursesSummaryStats.freePurchasedCount} ELSE ${coursesSummaryStats.freePurchasedCount} - 1 END`,
        paidPurchasedCount: sql`CASE WHEN ${isPaid} THEN ${coursesSummaryStats.paidPurchasedCount} - 1 ELSE ${coursesSummaryStats.paidPurchasedCount} END`,
      })
      .where(eq(coursesSummaryStats.courseId, courseId));
  }
}
