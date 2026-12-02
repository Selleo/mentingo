import { Inject, Injectable } from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";
import { and, eq, inArray, isNull, not, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { DatabasePg, type UUIDType } from "src/common";
import {
  userHasPermissionCondition,
  userLacksAnyPermissionsCondition,
} from "src/common/permissions/permission-sql.utils";
import { DB } from "src/storage/db/db.providers";
import { settings, tenants, users } from "src/storage/schema";

import type { AdminOverdueCourseNotificationRecipient } from "src/user/types/admin-overdue-course-notification-recipient.type";

/** Who receives the emails sent to admins and students about other users' activity. */
@Injectable()
export class UserNotificationRecipientRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async findAdminsNotifiedAboutNewUsers(emailToExclude: string) {
    return this.db
      .select({ id: users.id, email: users.email, tenantId: users.tenantId })
      .from(users)
      .innerJoin(settings, eq(users.id, settings.userId))
      .where(
        and(
          isNull(users.deletedAt),
          userHasPermissionCondition(this.db, users.id, users.tenantId, PERMISSIONS.TENANT_MANAGE),
          sql`${settings.settings}->>'adminNewUserNotification' = 'true'`,
          not(eq(users.email, emailToExclude)),
        ),
      );
  }

  async findAdminsNotifiedAboutFinishedCourses() {
    return this.db
      .select({ id: users.id, email: users.email, tenantId: users.tenantId })
      .from(users)
      .innerJoin(settings, eq(users.id, settings.userId))
      .where(
        and(
          userHasPermissionCondition(this.db, users.id, users.tenantId, PERMISSIONS.TENANT_MANAGE),
          sql`${settings.settings}->>'adminFinishedCourseNotification' = 'true'`,
          isNull(users.deletedAt),
        ),
      );
  }

  async findAdminsNotifiedAboutOverdueCourses(): Promise<
    AdminOverdueCourseNotificationRecipient[]
  > {
    const globalSettings = alias(settings, "global_settings");

    return this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        tenantId: users.tenantId,
        tenantHost: tenants.host,
        defaultEmailSettings: sql<
          AdminOverdueCourseNotificationRecipient["defaultEmailSettings"]
        >`json_build_object(
          'language',
          ${settings.settings}->>'language',
          'primaryColor',
          COALESCE(NULLIF(${globalSettings.settings}->>'primaryColor', ''), '#4796FD'),
          'companyName',
          COALESCE(NULLIF(${globalSettings.settings} #>> '{companyInformation,companyName}', ''), 'Mentingo.com')
        )`,
      })
      .from(users)
      .innerJoin(settings, eq(users.id, settings.userId))
      .innerJoin(tenants, eq(users.tenantId, tenants.id))
      .leftJoin(globalSettings, isNull(globalSettings.userId))
      .where(
        and(
          userHasPermissionCondition(
            this.db,
            users.id,
            users.tenantId,
            PERMISSIONS.COURSE_ENROLLMENT,
          ),
          sql`${settings.settings}->>'adminOverdueCourseNotification' = 'true'`,
          isNull(users.deletedAt),
        ),
      );
  }

  async findAdminsWithSettings() {
    return this.db
      .select({ user: users, settings })
      .from(users)
      .leftJoin(settings, eq(users.id, settings.userId))
      .where(
        and(
          userHasPermissionCondition(this.db, users.id, users.tenantId, PERMISSIONS.TENANT_MANAGE),
          isNull(users.deletedAt),
        ),
      );
  }

  /** Unlike deletion, a student here may use the learning mode. */
  async findStudentEmailsByIds(studentIds: UUIDType[]) {
    if (!studentIds.length) return [];

    return this.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(
        and(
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
          inArray(users.id, studentIds),
          isNull(users.deletedAt),
        ),
      );
  }
}
