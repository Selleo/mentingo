import { Inject, Injectable } from "@nestjs/common";
import {
  PERMISSIONS,
  LEARNING_PATH_ENROLLMENT_TYPES,
  type LearningPathEnrollmentType,
} from "@repo/shared";
import {
  and,
  countDistinct,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  not,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";
import { match } from "ts-pattern";

import { DatabasePg } from "src/common";
import { getGroupFilterConditions } from "src/common/helpers/getGroupFilterConditions";
import { getSortOptions } from "src/common/helpers/getSortOptions";
import { DEFAULT_PAGE_SIZE } from "src/common/pagination";
import { userHasAnyPermissionsCondition } from "src/common/permissions/permission-sql.utils";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import {
  groupLearningPaths,
  groupManagerGroups,
  groups,
  groupUsers,
  studentLearningPathCourses,
  studentLearningPaths,
  users,
} from "src/storage/schema";

import type { LearningPathEnrolledStudentsQuery } from "../learning-path.repository.types";
import type { UUIDType } from "src/common";

@Injectable()
export class LearningPathEnrollmentRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async getLearningPathStudentIds(pathId: UUIDType, dbInstance: DatabasePg = this.db) {
    const learningPathStudentIds = await dbInstance
      .select({
        studentId: studentLearningPaths.studentId,
      })
      .from(studentLearningPaths)
      .where(eq(studentLearningPaths.learningPathId, pathId));

    return learningPathStudentIds.map(({ studentId }) => studentId);
  }

  async getEnrolledLearningPathIds(
    pathIds: UUIDType[],
    studentId?: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (pathIds.length === 0 || !studentId) {
      return [];
    }

    const enrolledLearningPaths = await dbInstance
      .select({ learningPathId: studentLearningPaths.learningPathId })
      .from(studentLearningPaths)
      .where(
        and(
          inArray(studentLearningPaths.learningPathId, pathIds),
          eq(studentLearningPaths.studentId, studentId),
        ),
      );

    const enrolledIds = enrolledLearningPaths.map(({ learningPathId }) => learningPathId);

    return enrolledIds;
  }

  async getLearningPathIdsByGroupId(groupId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({ learningPathId: groupLearningPaths.learningPathId })
      .from(groupLearningPaths)
      .where(eq(groupLearningPaths.groupId, groupId));
  }

  async getStudentsWithEnrollmentDate(
    query: LearningPathEnrolledStudentsQuery,
    dbInstance: DatabasePg = this.db,
  ) {
    const {
      learningPathId,
      keyword,
      sort = "enrolledAt",
      groups: groupFilters,
      page = 1,
      perPage = DEFAULT_PAGE_SIZE,
      learnerScope,
      managedByUserId,
    } = query;
    const { sortOrder, sortedField } = getSortOptions(sort);
    const managedGroupCondition = managedByUserId
      ? exists(
          dbInstance
            .select({ id: groupManagerGroups.id })
            .from(groupManagerGroups)
            .where(
              and(
                eq(groupManagerGroups.managerUserId, managedByUserId),
                eq(groupManagerGroups.groupId, groups.id),
                eq(groupManagerGroups.tenantId, groups.tenantId),
              ),
            ),
        )
      : undefined;

    const hasLearningPathAdminPermissions = userHasAnyPermissionsCondition(
      dbInstance,
      users.id,
      users.tenantId,
      [
        PERMISSIONS.LEARNING_PATH_CREATE,
        PERMISSIONS.LEARNING_PATH_UPDATE,
        PERMISSIONS.LEARNING_PATH_UPDATE_OWN,
        PERMISSIONS.LEARNING_PATH_DELETE,
        PERMISSIONS.LEARNING_PATH_COURSE_UPDATE,
        PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN,
        PERMISSIONS.LEARNING_PATH_ENROLLMENT,
        PERMISSIONS.LEARNING_PATH_EXPORT,
      ],
    );

    const conditions = [
      eq(users.archived, false),
      isNull(users.deletedAt),
      not(hasLearningPathAdminPermissions),
      learnerScope,
    ];

    if (keyword) {
      const searchKeyword = keyword.toLowerCase();
      const keywordCondition = or(
        ilike(users.firstName, `%${searchKeyword}%`),
        ilike(users.lastName, `%${searchKeyword}%`),
        ilike(users.email, `%${searchKeyword}%`),
      );

      if (keywordCondition) conditions.push(keywordCondition);
    }

    if (groupFilters?.length) {
      conditions.push(getGroupFilterConditions(groupFilters));
    }

    const data = await dbInstance
      .select({
        name: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        id: users.id,
        enrolledAt: sql<string | null>`${studentLearningPaths.enrolledAt}`,
        groups: sql<Array<{ id: string; name: string }>>`
          COALESCE(
            json_agg(DISTINCT jsonb_build_object('id', ${
              groups.id
            }, 'name', ${this.localizationService.getLocalizedSqlField(
              groups.name,
              undefined,
              groups,
            )}))
            FILTER (WHERE ${groups.id} IS NOT NULL),
            '[]'
          )
        `.as("groups"),
        isEnrolledByGroup: sql<boolean>`
          CASE
            WHEN ${studentLearningPaths.enrollmentType} = ${LEARNING_PATH_ENROLLMENT_TYPES.GROUP}
              THEN TRUE
            ELSE FALSE
          END
        `,
      })
      .from(users)
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.studentId, users.id),
          eq(studentLearningPaths.learningPathId, learningPathId),
        ),
      )
      .leftJoin(groupUsers, eq(users.id, groupUsers.userId))
      .leftJoin(groups, and(eq(groupUsers.groupId, groups.id), managedGroupCondition))
      .where(and(...conditions))
      .groupBy(users.id, studentLearningPaths.enrolledAt, studentLearningPaths.enrollmentType)
      .orderBy(sortOrder(this.getEnrolledStudentsColumnToSortBy(sortedField)))
      .limit(perPage)
      .offset((page - 1) * perPage);

    const [{ totalItems }] = await dbInstance
      .select({ totalItems: countDistinct(users.id) })
      .from(users)
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.studentId, users.id),
          eq(studentLearningPaths.learningPathId, learningPathId),
        ),
      )
      .leftJoin(groupUsers, eq(users.id, groupUsers.userId))
      .leftJoin(groups, and(eq(groupUsers.groupId, groups.id), managedGroupCondition))
      .where(and(...conditions));

    return {
      data,
      pagination: {
        totalItems: totalItems || 0,
        page,
        perPage,
      },
    };
  }

  private getEnrolledStudentsColumnToSortBy(field: string) {
    return match<string, AnyPgColumn | SQL>(field)
      .with("firstName", () => users.firstName)
      .with("lastName", () => users.lastName)
      .with("email", () => users.email)
      .with(
        "isEnrolledByGroup",
        () => sql`
          CASE
            WHEN ${studentLearningPaths.enrollmentType} = ${LEARNING_PATH_ENROLLMENT_TYPES.GROUP} THEN 2
            WHEN ${studentLearningPaths.id} IS NOT NULL THEN 1
            ELSE 0
          END
        `,
      )
      .otherwise(() => studentLearningPaths.enrolledAt);
  }

  async getNotEnrolledUserIds(
    pathId: UUIDType,
    userIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (userIds.length === 0) return [];

    const notEnrolledUsers = await dbInstance
      .select({ id: users.id })
      .from(users)
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.studentId, users.id),
          eq(studentLearningPaths.learningPathId, pathId),
        ),
      )
      .where(
        and(
          inArray(users.id, userIds),
          sql`${users.deletedAt} IS NULL`,
          isNull(studentLearningPaths.id),
        ),
      );

    return notEnrolledUsers.map(({ id }) => id);
  }

  async getExistingGroupIds(groupIds: UUIDType[], dbInstance: DatabasePg = this.db) {
    if (groupIds.length === 0) return [];

    const existingGroups = await dbInstance
      .select({ id: groups.id })
      .from(groups)
      .where(inArray(groups.id, groupIds));

    return existingGroups.map(({ id }) => id);
  }

  async getStudentIdsByGroupIds(groupIds: UUIDType[], dbInstance: DatabasePg = this.db) {
    if (groupIds.length === 0) return [];

    const groupStudents = await dbInstance
      .selectDistinct({ studentId: groupUsers.userId })
      .from(groupUsers)
      .innerJoin(users, eq(users.id, groupUsers.userId))
      .where(and(inArray(groupUsers.groupId, groupIds), sql`${users.deletedAt} IS NULL`));

    return groupStudents.map(({ studentId }) => studentId);
  }

  async getNotEnrolledStudentIdsByGroupIds(
    pathId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (groupIds.length === 0) return [];

    const notEnrolledGroupStudents = await dbInstance
      .selectDistinct({ studentId: groupUsers.userId })
      .from(groupUsers)
      .innerJoin(users, eq(users.id, groupUsers.userId))
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.studentId, groupUsers.userId),
          eq(studentLearningPaths.learningPathId, pathId),
        ),
      )
      .where(
        and(
          inArray(groupUsers.groupId, groupIds),
          sql`${users.deletedAt} IS NULL`,
          isNull(studentLearningPaths.id),
        ),
      );

    return notEnrolledGroupStudents.map(({ studentId }) => studentId);
  }

  async getDirectlyEnrolledStudentIdsWithGroupAccess(
    pathId: UUIDType,
    studentIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (studentIds.length === 0) return [];

    const studentGroupUsers = alias(groupUsers, "student_group_users");
    const studentGroupLearningPaths = alias(groupLearningPaths, "student_group_learning_paths");

    const directlyEnrolledStudentsWithGroupAccess = await dbInstance
      .selectDistinct({ studentId: studentLearningPaths.studentId })
      .from(studentLearningPaths)
      .innerJoin(studentGroupUsers, eq(studentGroupUsers.userId, studentLearningPaths.studentId))
      .innerJoin(
        studentGroupLearningPaths,
        eq(studentGroupLearningPaths.groupId, studentGroupUsers.groupId),
      )
      .innerJoin(users, eq(users.id, studentLearningPaths.studentId))
      .where(
        and(
          eq(studentLearningPaths.learningPathId, pathId),
          eq(studentGroupLearningPaths.learningPathId, pathId),
          eq(studentLearningPaths.enrollmentType, LEARNING_PATH_ENROLLMENT_TYPES.DIRECT),
          inArray(studentLearningPaths.studentId, studentIds),
          sql`${users.deletedAt} IS NULL`,
        ),
      );

    return directlyEnrolledStudentsWithGroupAccess.map(({ studentId }) => studentId);
  }

  async getDirectlyEnrolledStudentIdsWithoutGroupAccess(
    pathId: UUIDType,
    studentIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (studentIds.length === 0) return [];

    const studentGroupUsers = alias(groupUsers, "student_group_users");
    const studentGroupLearningPaths = alias(groupLearningPaths, "student_group_learning_paths");

    const directlyEnrolledStudentsWithoutGroupAccess = await dbInstance
      .select({ studentId: studentLearningPaths.studentId })
      .from(studentLearningPaths)
      .leftJoin(studentGroupUsers, eq(studentGroupUsers.userId, studentLearningPaths.studentId))
      .leftJoin(
        studentGroupLearningPaths,
        and(
          eq(studentGroupLearningPaths.groupId, studentGroupUsers.groupId),
          eq(studentGroupLearningPaths.learningPathId, pathId),
        ),
      )
      .where(
        and(
          eq(studentLearningPaths.learningPathId, pathId),
          eq(studentLearningPaths.enrollmentType, LEARNING_PATH_ENROLLMENT_TYPES.DIRECT),
          inArray(studentLearningPaths.studentId, studentIds),
        ),
      )
      .groupBy(studentLearningPaths.studentId)
      .having(sql`COUNT(${studentGroupLearningPaths.id}) = 0`);

    return directlyEnrolledStudentsWithoutGroupAccess.map(({ studentId }) => studentId);
  }

  async getGroupEnrolledStudentIdsWithoutOtherGroupAccess(
    pathId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (groupIds.length === 0) return [];

    const removedGroupUsers = alias(groupUsers, "removed_group_users");
    const removedGroupLearningPaths = alias(groupLearningPaths, "removed_group_learning_paths");
    const otherGroupUsers = alias(groupUsers, "other_group_users");
    const otherGroupLearningPaths = alias(groupLearningPaths, "other_group_learning_paths");

    const groupEnrolledStudentsWithoutOtherGroupAccess = await dbInstance
      .select({ studentId: studentLearningPaths.studentId })
      .from(studentLearningPaths)
      .innerJoin(removedGroupUsers, eq(removedGroupUsers.userId, studentLearningPaths.studentId))
      .innerJoin(
        removedGroupLearningPaths,
        and(
          eq(removedGroupLearningPaths.groupId, removedGroupUsers.groupId),
          eq(removedGroupLearningPaths.learningPathId, pathId),
        ),
      )
      .leftJoin(
        otherGroupUsers,
        and(
          eq(otherGroupUsers.userId, studentLearningPaths.studentId),
          not(inArray(otherGroupUsers.groupId, groupIds)),
        ),
      )
      .leftJoin(
        otherGroupLearningPaths,
        and(
          eq(otherGroupLearningPaths.groupId, otherGroupUsers.groupId),
          eq(otherGroupLearningPaths.learningPathId, pathId),
        ),
      )
      .where(
        and(
          eq(studentLearningPaths.learningPathId, pathId),
          eq(studentLearningPaths.enrollmentType, LEARNING_PATH_ENROLLMENT_TYPES.GROUP),
          inArray(removedGroupLearningPaths.groupId, groupIds),
        ),
      )
      .groupBy(studentLearningPaths.studentId)
      .having(sql`COUNT(${otherGroupLearningPaths.id}) = 0`);

    return groupEnrolledStudentsWithoutOtherGroupAccess.map(({ studentId }) => studentId);
  }

  async getEnrolledGroupIds(
    pathId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (groupIds.length === 0) return [];

    const enrolledGroups = await dbInstance
      .select({ groupId: groupLearningPaths.groupId })
      .from(groupLearningPaths)
      .where(
        and(
          eq(groupLearningPaths.learningPathId, pathId),
          inArray(groupLearningPaths.groupId, groupIds),
        ),
      );

    return enrolledGroups.map(({ groupId }) => groupId);
  }

  async insertGroupLearningPaths(
    pathId: UUIDType,
    groupIds: UUIDType[],
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (groupIds.length === 0) return [];

    return dbInstance
      .insert(groupLearningPaths)
      .values(
        groupIds.map((groupId) => ({
          groupId,
          learningPathId: pathId,
          tenantId,
        })),
      )
      .onConflictDoNothing({
        target: [groupLearningPaths.groupId, groupLearningPaths.learningPathId],
      })
      .returning();
  }

  async insertStudentLearningPaths(
    pathId: UUIDType,
    studentIds: UUIDType[],
    enrollmentType: LearningPathEnrollmentType,
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (studentIds.length === 0) return [];

    return dbInstance
      .insert(studentLearningPaths)
      .values(
        studentIds.map((studentId) => ({
          studentId,
          learningPathId: pathId,
          enrollmentType,
          tenantId,
        })),
      )
      .onConflictDoNothing({
        target: [studentLearningPaths.studentId, studentLearningPaths.learningPathId],
      })
      .returning();
  }

  async updateStudentLearningPathEnrollmentType(
    pathId: UUIDType,
    studentIds: UUIDType[],
    enrollmentType: LearningPathEnrollmentType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (studentIds.length === 0) return [];

    return dbInstance
      .update(studentLearningPaths)
      .set({ enrollmentType })
      .where(
        and(
          eq(studentLearningPaths.learningPathId, pathId),
          inArray(studentLearningPaths.studentId, studentIds),
        ),
      )
      .returning({ studentId: studentLearningPaths.studentId });
  }

  async deleteStudentLearningPaths(
    pathId: UUIDType,
    studentIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (studentIds.length === 0) return [];

    return dbInstance
      .delete(studentLearningPaths)
      .where(
        and(
          eq(studentLearningPaths.learningPathId, pathId),
          inArray(studentLearningPaths.studentId, studentIds),
        ),
      )
      .returning({ studentId: studentLearningPaths.studentId });
  }

  async insertStudentLearningPathCourses(
    pathId: UUIDType,
    studentIds: UUIDType[],
    courseIds: UUIDType[],
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (studentIds.length === 0 || courseIds.length === 0) return [];

    const links = studentIds.flatMap((studentId) =>
      courseIds.map((courseId) => ({
        studentId,
        learningPathId: pathId,
        courseId,
        tenantId,
      })),
    );

    return dbInstance
      .insert(studentLearningPathCourses)
      .values(links)
      .onConflictDoNothing({
        target: [
          studentLearningPathCourses.studentId,
          studentLearningPathCourses.learningPathId,
          studentLearningPathCourses.courseId,
        ],
      })
      .returning();
  }

  async deleteGroupLearningPaths(
    pathId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (groupIds.length === 0) return [];

    return dbInstance
      .delete(groupLearningPaths)
      .where(
        and(
          eq(groupLearningPaths.learningPathId, pathId),
          inArray(groupLearningPaths.groupId, groupIds),
        ),
      )
      .returning({ groupId: groupLearningPaths.groupId });
  }

  async getManagedGroupIds(
    managerUserId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (groupIds.length === 0) return [];

    const managedGroups = await dbInstance
      .select({ id: groupManagerGroups.groupId })
      .from(groupManagerGroups)
      .where(
        and(
          eq(groupManagerGroups.managerUserId, managerUserId),
          inArray(groupManagerGroups.groupId, groupIds),
        ),
      );

    return managedGroups.map(({ id }) => id);
  }
}
