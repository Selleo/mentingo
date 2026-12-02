import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import request from "supertest";

import { createGroupFactory } from "../../../test/factory/group.factory";
import { addSystemRoleToUserInTests } from "../../../test/helpers/permission-role-helpers";
import {
  arrangeSignedInUserWithRole,
  arrangeUserWithRole,
  createUserManagementTestContext,
  resetUserManagementTenant,
  updateTenantGlobalSetting,
  type UserManagementTestContext,
} from "../../../test/helpers/user-management";

import {
  DELETED_USER,
  LISTED_USERS,
  LISTING_GROUPS,
  ROLE_LISTING_CASES,
  USER_FILTER_CASES,
  USER_SORT_CASES,
  type ListedUserKey,
  type ListingGroupKey,
} from "./user-listing.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { SignedInUser } from "../../../test/helpers/tenant-user-limit";

type ListedUserResponse = { id: string; email: string };

describe("User listing (e2e)", () => {
  let context: UserManagementTestContext;
  let admin: SignedInUser;
  let seededUsers: Record<ListedUserKey, UserWithCredentials>;
  let seededGroupIds: Record<ListingGroupKey, string>;

  const listUsers = (query: Record<string, unknown>) =>
    request(context.app.getHttpServer())
      .get("/api/user/all")
      .query(query)
      .set("Cookie", admin.cookie)
      .expect(200);

  const emailsOf = (userKeys: ListedUserKey[]) =>
    userKeys.map((userKey) => LISTED_USERS[userKey].email);

  const arrangeListedUsers = async () => {
    const { ADMIN, ...otherUsers } = LISTED_USERS;
    const { roleSlug: adminRoleSlug, ...adminAttributes } = ADMIN;
    admin = await arrangeSignedInUserWithRole(context, adminRoleSlug, adminAttributes);

    const createdUsers: Partial<Record<ListedUserKey, UserWithCredentials>> = { ADMIN: admin.user };

    for (const [userKey, { roleSlug, ...attributes }] of Object.entries(otherUsers)) {
      createdUsers[userKey as ListedUserKey] = await arrangeUserWithRole(
        context,
        roleSlug,
        attributes,
      );
    }

    seededUsers = createdUsers as Record<ListedUserKey, UserWithCredentials>;
  };

  const arrangeListingGroups = async () => {
    const groupIds: Partial<Record<ListingGroupKey, string>> = {};

    for (const [groupKey, { name, members }] of Object.entries(LISTING_GROUPS)) {
      const group = await context.runAsTenant(context.tenantId, () =>
        createGroupFactory(context.db)
          .withMembers(members.map((memberKey) => seededUsers[memberKey].id))
          .create({ name }),
      );
      groupIds[groupKey as ListingGroupKey] = group.id;
    }

    seededGroupIds = groupIds as Record<ListingGroupKey, string>;
  };

  const arrangeDeletedUser = async () => {
    const { roleSlug, ...attributes } = DELETED_USER;
    await arrangeUserWithRole(context, roleSlug, {
      ...attributes,
      deletedAt: "2026-02-01T00:00:00.000Z",
    });
  };

  beforeAll(async () => {
    context = await createUserManagementTestContext();
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
    await arrangeListedUsers();
    await arrangeListingGroups();
    await arrangeDeletedUser();
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  describe("GET /api/user/all", () => {
    it.each(USER_FILTER_CASES)(
      "returns $description",
      async ({ query, groupKeys, expectedUsers }) => {
        const groups = groupKeys?.map((groupKey) => seededGroupIds[groupKey]);

        const response = await listUsers({ ...query, ...(groups && { groups }) });

        expect(response.body.data.map(({ email }: ListedUserResponse) => email)).toEqual(
          emailsOf(expectedUsers),
        );
        expect(response.body.pagination).toMatchObject({ totalItems: expectedUsers.length });
      },
    );

    it.each(USER_SORT_CASES)("orders users by $sort", async ({ sort, expectedUsers }) => {
      const response = await listUsers({ sort });

      expect(response.body.data.map(({ email }: ListedUserResponse) => email)).toEqual(
        emailsOf(expectedUsers),
      );
    });

    it("returns the requested page and counts every matching user", async () => {
      const response = await listUsers({ page: 2, perPage: 2 });

      expect(response.body).toMatchObject({
        data: [
          { email: LISTED_USERS.STUDENT_IN_BOTH_GROUPS.email },
          { email: LISTED_USERS.STUDENT_IN_ONE_GROUP.email },
        ],
        pagination: { totalItems: 5, page: 2, perPage: 2 },
      });
      expect(response.body.data).toHaveLength(2);
    });

    it("describes each user's roles by priority, groups and directory management", async () => {
      const student = seededUsers.STUDENT_IN_BOTH_GROUPS;
      await context.runAsTenant(context.tenantId, () =>
        addSystemRoleToUserInTests(
          context.db,
          student.id,
          context.tenantId,
          SYSTEM_ROLE_SLUGS.TRAINER,
        ),
      );

      const response = await listUsers({ keyword: LISTED_USERS.STUDENT_IN_BOTH_GROUPS.email });

      expect(response.body.data).toEqual([
        expect.objectContaining({
          id: student.id,
          firstName: LISTED_USERS.STUDENT_IN_BOTH_GROUPS.firstName,
          lastName: LISTED_USERS.STUDENT_IN_BOTH_GROUPS.lastName,
          archived: false,
          roleSlugs: [SYSTEM_ROLE_SLUGS.TRAINER, SYSTEM_ROLE_SLUGS.STUDENT],
          groups: expect.arrayContaining([
            { id: seededGroupIds.NORTH, name: LISTING_GROUPS.NORTH.name },
            { id: seededGroupIds.SOUTH, name: LISTING_GROUPS.SOUTH.name },
          ]),
          isDirectoryManaged: false,
          isRoleOverridden: false,
          profilePictureUrl: null,
        }),
      ]);
      expect(response.body.data[0].groups).toHaveLength(2);
    });

    it("leaves soft-deleted users out even when the keyword matches them", async () => {
      const response = await listUsers({ keyword: DELETED_USER.email });

      expect(response.body).toMatchObject({ data: [], pagination: { totalItems: 0 } });
    });

    it("refuses users without the user management permission", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

      await request(context.app.getHttpServer())
        .get("/api/user/all")
        .set("Cookie", student.cookie)
        .expect(403);
    });
  });

  describe("GET /api/user/roles", () => {
    it.each(ROLE_LISTING_CASES)(
      "lists the tenant's roles by priority while live training is $liveTraining",
      async ({ liveTrainingEnabled, expectedRoleSlugs }) => {
        await updateTenantGlobalSetting(context, "liveTrainingEnabled", liveTrainingEnabled);

        const response = await request(context.app.getHttpServer())
          .get("/api/user/roles")
          .set("Cookie", admin.cookie)
          .expect(200);

        expect(response.body.data.map(({ slug }: { slug: string }) => slug)).toEqual(
          expectedRoleSlugs,
        );
      },
    );
  });
});
