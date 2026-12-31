import { faker } from "@faker-js/faker";
import { TENANT_STATUSES, TENANT_USER_CAPACITY_ALERT_LEVELS } from "@repo/shared";
import { Factory } from "fishery";

import { tenants } from "../../src/storage/schema";

import type { InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type TenantTest = InferSelectModel<typeof tenants>;

/** Creates tenants through the admin connection, since the tenants table is not tenant-scoped. */
export const createTenantFactory = (dbAdmin: DatabasePg) => {
  return Factory.define<TenantTest>(({ onCreate }) => {
    onCreate(async (tenant) => {
      const [inserted] = await dbAdmin.insert(tenants).values(tenant).returning();

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      name: faker.company.name(),
      host: `https://${faker.string.alphanumeric(12).toLowerCase()}.tenant.local`,
      status: TENANT_STATUSES.ACTIVE,
      isManaging: false,
      accessEndsAt: null,
      accessEndedPageUrl: null,
      maxUsers: null,
      maxUsersOverflowPercentage: 0,
      userLimitEnforcedFrom: null,
      userCapacityAlertLevel: TENANT_USER_CAPACITY_ALERT_LEVELS.WITHIN_LIMIT,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });
};
