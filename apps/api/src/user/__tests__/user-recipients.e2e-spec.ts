import { SYSTEM_ROLE_PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { permissionRoles, permissionRuleSetPermissions } from "src/storage/schema";
import { UserService } from "src/user/user.service";

import { createTenantFactory } from "../../../test/factory/tenant.factory";
import {
  arrangeUserWithRole,
  createUserManagementTestContext,
  resetUserManagementTenant,
  updateTenantGlobalSetting,
  updateUserSetting,
  type UserManagementTestContext,
} from "../../../test/helpers/user-management";

import {
  DEFAULT_EMAIL_BRANDING,
  OVERDUE_RECIPIENT_BRANDING_CASES,
  RECIPIENT_LANGUAGE,
  RECIPIENT_QUERIES,
  RECIPIENT_QUERY_CASES,
  RECIPIENT_ROSTER,
  type RosterMemberKey,
} from "./user-recipients.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { UUIDType } from "src/common";

type RecipientQuery = (typeof RECIPIENT_QUERIES)[keyof typeof RECIPIENT_QUERIES];

const ROSTER_DELETION_DATE = "2026-02-01T00:00:00.000Z";

describe("User recipients and system roles (e2e)", () => {
  let context: UserManagementTestContext;
  let userService: UserService;
  let otherTenantId: UUIDType;
  let roster: Record<RosterMemberKey, UserWithCredentials>;

  const inTenant = <T>(callback: () => Promise<T>) =>
    context.runAsTenant(context.tenantId, callback);

  const arrangeRoster = async () => {
    const arrangedMembers: Partial<Record<RosterMemberKey, UserWithCredentials>> = {};

    for (const [memberKey, member] of Object.entries(RECIPIENT_ROSTER)) {
      const user = await arrangeUserWithRole(context, member.roleSlug, {
        email: member.email,
        deletedAt: member.deleted ? ROSTER_DELETION_DATE : null,
        ...(member.inOtherTenant && { tenantId: otherTenantId }),
      });

      for (const [settingKey, enabled] of Object.entries(member.notificationSettings)) {
        await updateUserSetting(context, user.id, settingKey, enabled);
      }

      arrangedMembers[memberKey as RosterMemberKey] = user;
    }

    roster = arrangedMembers as Record<RosterMemberKey, UserWithCredentials>;
  };

  const findRecipientEmails = (query: RecipientQuery) =>
    match(query)
      .with(RECIPIENT_QUERIES.NEW_USER_NOTIFICATION, () =>
        userService.getAdminsToNotifyAboutNewUser(RECIPIENT_ROSTER.NEWLY_REGISTERED_ADMIN.email),
      )
      .with(RECIPIENT_QUERIES.FINISHED_COURSE_NOTIFICATION, () =>
        userService.getAdminsToNotifyAboutFinishedCourse(),
      )
      .with(RECIPIENT_QUERIES.OVERDUE_COURSE_NOTIFICATION, () =>
        userService.getAdminsToNotifyAboutOverdueCourse(),
      )
      .with(RECIPIENT_QUERIES.ADMINS_WITH_SETTINGS, async () =>
        (await userService.getAdminsWithSettings()).map(({ user }) => user),
      )
      .with(RECIPIENT_QUERIES.STUDENT_EMAILS, () =>
        userService.getStudentEmailsByIds(Object.values(roster).map(({ id }) => id)),
      )
      .exhaustive();

  const emailsOf = (memberKeys: RosterMemberKey[]) =>
    memberKeys.map((memberKey) => RECIPIENT_ROSTER[memberKey].email).sort();

  beforeAll(async () => {
    context = await createUserManagementTestContext();
    userService = context.app.get(UserService);
    ({ id: otherTenantId } = await createTenantFactory(context.dbAdmin).create());
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
    await arrangeRoster();
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  describe("notification recipients", () => {
    it.each(RECIPIENT_QUERY_CASES)(
      "finds the $query within the tenant",
      async ({ query, expectedRecipients }) => {
        const recipients = await inTenant(() => findRecipientEmails(query));

        expect(recipients.map(({ email }) => email).sort()).toEqual(emailsOf(expectedRecipients));
      },
    );

    it("returns each admin's settings with the admin", async () => {
      const adminsWithSettings = await inTenant(() => userService.getAdminsWithSettings());

      expect(
        adminsWithSettings.find(({ user }) => user.id === roster.UNSUBSCRIBED_ADMIN.id),
      ).toMatchObject({
        user: { email: RECIPIENT_ROSTER.UNSUBSCRIBED_ADMIN.email },
        settings: {
          userId: roster.UNSUBSCRIBED_ADMIN.id,
          settings: RECIPIENT_ROSTER.UNSUBSCRIBED_ADMIN.notificationSettings,
        },
      });
    });

    it.each(OVERDUE_RECIPIENT_BRANDING_CASES)(
      "addresses overdue course emails in the admin's language with $branding",
      async ({ tenantPrimaryColor, expectedPrimaryColor }) => {
        if (tenantPrimaryColor) {
          await updateTenantGlobalSetting(context, "primaryColor", tenantPrimaryColor);
        }
        await updateUserSetting(
          context,
          roster.SUBSCRIBED_ADMIN.id,
          "language",
          RECIPIENT_LANGUAGE,
        );

        const recipients = await inTenant(() => userService.getAdminsToNotifyAboutOverdueCourse());

        expect(recipients.find(({ id }) => id === roster.SUBSCRIBED_ADMIN.id)).toEqual({
          id: roster.SUBSCRIBED_ADMIN.id,
          email: RECIPIENT_ROSTER.SUBSCRIBED_ADMIN.email,
          firstName: roster.SUBSCRIBED_ADMIN.firstName,
          lastName: roster.SUBSCRIBED_ADMIN.lastName,
          tenantId: context.tenantId,
          tenantHost: expect.any(String),
          defaultEmailSettings: {
            language: RECIPIENT_LANGUAGE,
            primaryColor: expectedPrimaryColor,
            companyName: DEFAULT_EMAIL_BRANDING.companyName,
          },
        });
      },
    );
  });

  describe("system roles", () => {
    const permissionsOfRole = (tenantId: UUIDType, roleSlug: string) =>
      context.runAsTenant(tenantId, () =>
        userService.getPermissionsForRoleSlugs([roleSlug], tenantId),
      );

    const arrangeTenantWithSystemRoles = async () => {
      const tenant = await createTenantFactory(context.dbAdmin).create();
      await context.runAsTenant(tenant.id, () => userService.ensureSystemRolesForTenant(tenant.id));

      return tenant.id;
    };

    it("combines the permissions of every given role without duplicates", async () => {
      const permissions = await inTenant(() =>
        userService.getPermissionsForRoleSlugs(
          [SYSTEM_ROLE_SLUGS.STUDENT, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR, SYSTEM_ROLE_SLUGS.STUDENT],
          context.tenantId,
        ),
      );

      expect([...permissions].sort()).toEqual(
        [
          ...new Set([
            ...SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.STUDENT],
            ...SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.CONTENT_CREATOR],
          ]),
        ].sort(),
      );
    });

    it("grants no permissions for no roles", async () => {
      const permissions = await inTenant(() =>
        userService.getPermissionsForRoleSlugs([], context.tenantId),
      );

      expect(permissions).toEqual([]);
    });

    it("gives a new tenant every system role with its default permissions", async () => {
      const tenantId = await arrangeTenantWithSystemRoles();

      for (const roleSlug of Object.values(SYSTEM_ROLE_SLUGS)) {
        expect([...(await permissionsOfRole(tenantId, roleSlug))].sort()).toEqual(
          [...SYSTEM_ROLE_PERMISSIONS[roleSlug]].sort(),
        );
      }
    });

    it("restores renamed system roles and removed default permissions", async () => {
      const tenantId = await arrangeTenantWithSystemRoles();
      await context.dbAdmin
        .update(permissionRoles)
        .set({ name: "Renamed learners" })
        .where(
          and(
            eq(permissionRoles.tenantId, tenantId),
            eq(permissionRoles.slug, SYSTEM_ROLE_SLUGS.STUDENT),
          ),
        );
      await context.dbAdmin
        .delete(permissionRuleSetPermissions)
        .where(eq(permissionRuleSetPermissions.tenantId, tenantId));

      await context.runAsTenant(tenantId, () => userService.ensureSystemRolesForTenant(tenantId));

      const [studentRole] = await context.dbAdmin
        .select({ name: permissionRoles.name })
        .from(permissionRoles)
        .where(
          and(
            eq(permissionRoles.tenantId, tenantId),
            eq(permissionRoles.slug, SYSTEM_ROLE_SLUGS.STUDENT),
          ),
        );

      expect(studentRole).toEqual({ name: "Student" });
      expect([...(await permissionsOfRole(tenantId, SYSTEM_ROLE_SLUGS.STUDENT))].sort()).toEqual(
        [...SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.STUDENT]].sort(),
      );
    });

    it("keeps one of each system role when run again", async () => {
      const tenantId = await arrangeTenantWithSystemRoles();

      await context.runAsTenant(tenantId, () => userService.ensureSystemRolesForTenant(tenantId));

      const roles = await context.dbAdmin
        .select({ slug: permissionRoles.slug })
        .from(permissionRoles)
        .where(eq(permissionRoles.tenantId, tenantId));

      expect(roles.map(({ slug }) => slug).sort()).toEqual(Object.values(SYSTEM_ROLE_SLUGS).sort());
    });
  });
});
