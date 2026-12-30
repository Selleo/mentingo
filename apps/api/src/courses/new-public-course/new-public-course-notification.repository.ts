import { Inject, Injectable } from "@nestjs/common";
import { COURSE_STATUSES, PERMISSIONS } from "@repo/shared";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import {
  userHasPermissionCondition,
  userLacksAnyPermissionsCondition,
} from "src/common/permissions/permission-sql.utils";
import { DB } from "src/storage/db/db.providers";
import { courses, settings, users } from "src/storage/schema";

import type {
  NewPublicCourseLearner,
  PublicCourseNameSource,
} from "./new-public-course-notification.types";

@Injectable()
export class NewPublicCourseNotificationRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  /** Reads the course as it is now, so a course unpublished before delivery is skipped. */
  async findPublicCourse(courseId: UUIDType): Promise<PublicCourseNameSource | undefined> {
    const [course] = await this.db
      .select({
        id: courses.id,
        title: courses.title,
        baseLanguage: courses.baseLanguage,
        availableLocales: courses.availableLocales,
      })
      .from(courses)
      .where(
        and(
          eq(courses.id, courseId),
          eq(courses.status, COURSE_STATUSES.PUBLISHED),
          eq(courses.isArchived, false),
        ),
      );

    return course;
  }

  /** Learners who can browse public courses, excluding authors and its publisher. */
  async findLearnersToNotify(
    tenantId: UUIDType,
    publisherId: UUIDType,
  ): Promise<NewPublicCourseLearner[]> {
    return this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        language: sql<string | null>`${settings.settings}->>'language'`,
      })
      .from(users)
      .leftJoin(settings, and(eq(settings.userId, users.id), eq(settings.tenantId, tenantId)))
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.archived, false),
          isNull(users.deletedAt),
          ne(users.email, ""),
          ne(users.id, publisherId),
          userHasPermissionCondition(this.db, users.id, users.tenantId, PERMISSIONS.COURSE_READ),
          userHasPermissionCondition(
            this.db,
            users.id,
            users.tenantId,
            PERMISSIONS.LEARNING_PROGRESS_UPDATE,
          ),
          userLacksAnyPermissionsCondition(this.db, users.id, users.tenantId, [
            PERMISSIONS.COURSE_UPDATE,
            PERMISSIONS.COURSE_UPDATE_OWN,
          ]),
        ),
      )
      .orderBy(users.id);
  }
}
