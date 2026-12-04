import { faker } from "@faker-js/faker";

import { createTenantFactory } from "../factory/tenant.factory";
import { createUserFactory } from "../factory/user.factory";

import type { TenantUserLimitTestContext } from "./tenant-user-limit";
import type { TenantTest } from "../factory/tenant.factory";
import type { UserWithCredentials } from "../factory/user.factory";
import type { UUIDType } from "src/common";

export type TenantUsageTestContext = TenantUserLimitTestContext;

export type UsageOrganization = {
  tenant: TenantTest;
  users: UserWithCredentials[];
};

/** A unique name prefix for this test's organizations. */
export const createUsageSearchPrefix = () => `usage-${faker.string.alphanumeric(10).toLowerCase()}`;

/** Creates a client organization with users; archived users don't count towards its users. */
export async function arrangeUsageOrganization(
  { dbAdmin, db, runAsTenant }: TenantUsageTestContext,
  {
    name,
    userCount,
    archivedUserCount = 0,
  }: { name: string; userCount: number; archivedUserCount?: number },
): Promise<UsageOrganization> {
  const tenant = await createTenantFactory(dbAdmin).create({ name });
  const userAttributes = [
    ...Array.from({ length: userCount }, () => ({ archived: false })),
    ...Array.from({ length: archivedUserCount }, () => ({ archived: true })),
  ];

  const users = await runAsTenant(tenant.id, async () => {
    const createdUsers: UserWithCredentials[] = [];

    for (const attributes of userAttributes) {
      createdUsers.push(
        await createUserFactory(db)
          .withUserSettings(db)
          .create({ tenantId: tenant.id, ...attributes }),
      );
    }

    return createdUsers;
  });

  return { tenant, users };
}

/** Finds one organization's usage row in a list or snapshot response. */
export const findTenantUsage = <T extends { tenantId: UUIDType }>(rows: T[], tenantId: UUIDType) =>
  rows.find((row) => row.tenantId === tenantId);
