import { TENANT_USAGE_FEATURES, TENANT_USAGE_WINDOWS } from "@repo/shared";
import { inArray } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { CONTENT_MARKETPLACE_ENV } from "src/content-marketplace/content-marketplace.constants";
import { EnvService } from "src/env/services/env.service";
import { McpToolUsageRepository } from "src/mcp/mcp-tool-usage.repository";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { tenants } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createActivityLogFactory } from "../../../test/factory/activity-log.factory";
import { createAssistantConversationFactory } from "../../../test/factory/assistant-conversation.factory";
import { createContentMarketplaceLineageFactory } from "../../../test/factory/content-marketplace-lineage.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createMcpToolUsageDayFactory } from "../../../test/factory/mcp-tool-usage.factory";
import { createSecretFactory } from "../../../test/factory/secret.factory";
import { issueIntegrationKey } from "../../../test/helpers/integration-keys";
import {
  arrangeUsageOrganization,
  createUsageSearchPrefix,
  findTenantUsage,
} from "../../../test/helpers/tenant-usage";
import { resetTenantUserLimit } from "../../../test/helpers/tenant-user-limit";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  FEATURE_USAGE_KINDS,
  FEATURE_USAGE_SCENARIOS,
  ORGANIZATION_ACTIVITY,
  USAGE_ACTORS,
  WINDOW_METRIC_SCENARIOS,
} from "./tenant-usage.scenarios";

import type { TenantUsageTestContext, UsageOrganization } from "../../../test/helpers/tenant-usage";
import type { TenantUsageItem } from "../tenant-usage.types";
import type { INestApplication } from "@nestjs/common";
import type { TenantUsageWindow } from "@repo/shared";
import type { UUIDType } from "src/common";

type FeatureUsageScenario = (typeof FEATURE_USAGE_SCENARIOS)[number];

describe("Tenant usage (e2e)", () => {
  let app: INestApplication;
  let context: TenantUsageTestContext;
  let searchPrefix: string;
  let createdTenantIds: UUIDType[] = [];

  const arrangeOrganization = async (
    nameSuffix: string,
    options: { userCount: number; archivedUserCount?: number },
  ) => {
    const organization = await arrangeUsageOrganization(context, {
      name: `${searchPrefix}-${nameSuffix}`,
      ...options,
    });
    createdTenantIds.push(organization.tenant.id);

    return organization;
  };

  const runInOrganization = <T>(organization: UsageOrganization, callback: () => Promise<T>) =>
    context.runAsTenant(organization.tenant.id, callback);

  const getUsageSnapshot = (apiKey: string, window: TenantUsageWindow) =>
    request(app.getHttpServer())
      .get("/api/integration/tenants/usage")
      .query({ window })
      .set("X-API-Key", apiKey);

  /** Reads an organization's usage the way Mission Control does, with a managing key. */
  const getOrganizationUsage = async (
    organization: UsageOrganization,
    window: TenantUsageWindow = TENANT_USAGE_WINDOWS.LAST_30_DAYS,
  ): Promise<TenantUsageItem | undefined> => {
    const { apiKey } = await issueIntegrationKey({
      app,
      dbAdmin: context.dbAdmin,
      isManaging: true,
    });
    const response = await getUsageSnapshot(apiKey, window).expect(200);

    return findTenantUsage<TenantUsageItem>(response.body.data.tenants, organization.tenant.id);
  };

  const arrangeFeatureUsage = (
    organization: UsageOrganization,
    usage: FeatureUsageScenario["usage"],
  ) => {
    const [user] = organization.users;

    return runInOrganization(organization, async () =>
      match(usage)
        .with({ kind: FEATURE_USAGE_KINDS.MCP_TOOL_CALLS }, ({ toolCallCount }) =>
          createMcpToolUsageDayFactory(context.db).create({ userId: user.id, toolCallCount }),
        )
        .with(
          { kind: FEATURE_USAGE_KINDS.ASSISTANT_MESSAGES },
          ({ source, fromUser, fromAssistant }) =>
            createAssistantConversationFactory(context.db)
              .withMessages({ fromUser, fromAssistant })
              .create({ userId: user.id, source }),
        )
        .with({ kind: FEATURE_USAGE_KINDS.LOGIN }, ({ method }) =>
          createActivityLogFactory(context.db).byActor(user).login(method).create(),
        )
        .with({ kind: FEATURE_USAGE_KINDS.ACTIVITY }, ({ actionType, daysAgo }) =>
          createActivityLogFactory(context.db)
            .byActor(user)
            .occurredDaysAgo(daysAgo)
            .create({ actionType, metadata: { operation: actionType } }),
        )
        .with({ kind: FEATURE_USAGE_KINDS.PLUGIN_SECRET }, ({ secretName }) =>
          createSecretFactory(app.get(EnvService)).create({ name: secretName }),
        )
        .with({ kind: FEATURE_USAGE_KINDS.MARKETPLACE_COURSES }, async ({ courseCount }) => {
          await createSecretFactory(app.get(EnvService)).create({
            name: CONTENT_MARKETPLACE_ENV.API_KEY,
          });

          for (let courseIndex = 0; courseIndex < courseCount; courseIndex++) {
            const course = await createCourseFactory(context.db).create({ authorId: user.id });
            await createContentMarketplaceLineageFactory(context.db).create({
              courseId: course.id,
            });
          }
        })
        .exhaustive(),
    );
  };

  const resetDefaultTenant = async () => {
    await context.runAsTenant(context.tenantId, () =>
      truncateAllTables(context.dbAdmin, context.db),
    );
    await resetTenantUserLimit(context);
  };

  beforeAll(async () => {
    const e2eTest = await createE2ETest({ useDbProxy: true });
    app = e2eTest.app;
    context = {
      app,
      db: app.get(DB),
      dbAdmin: app.get(DB_ADMIN),
      tenantId: e2eTest.defaultTenantId,
      runAsTenant: e2eTest.runAsTenant,
    };
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    searchPrefix = createUsageSearchPrefix();
    await resetDefaultTenant();
  });

  afterEach(async () => {
    if (createdTenantIds.length) {
      await context.dbAdmin.delete(tenants).where(inArray(tenants.id, createdTenantIds));
      createdTenantIds = [];
    }

    await resetDefaultTenant();
  });

  it.each(WINDOW_METRIC_SCENARIOS)(
    "reports activity for the last $window compared with the period before",
    async ({ window, expectedMetrics }) => {
      const organization = await arrangeOrganization("activity", {
        userCount: 2,
        archivedUserCount: 1,
      });
      const [firstUser, secondUser, archivedUser] = organization.users;
      const actorByKind = {
        [USAGE_ACTORS.FIRST]: firstUser,
        [USAGE_ACTORS.SECOND]: secondUser,
        [USAGE_ACTORS.ARCHIVED]: archivedUser,
      };

      await runInOrganization(organization, async () => {
        for (const { actor, actionType, daysAgo } of ORGANIZATION_ACTIVITY) {
          await createActivityLogFactory(context.db)
            .byActor(actorByKind[actor])
            .occurredDaysAgo(daysAgo)
            .create({ actionType, metadata: { operation: actionType } });
        }
      });

      const tenantUsage = await getOrganizationUsage(organization, window);

      expect(tenantUsage).toMatchObject({
        tenantId: organization.tenant.id,
        ...expectedMetrics,
      });
    },
  );

  it.each(FEATURE_USAGE_SCENARIOS)("$behaviour", async ({ usage, expectedFeature }) => {
    const organization = await arrangeOrganization("feature", { userCount: 1 });

    await arrangeFeatureUsage(organization, usage);

    const tenantUsage = await getOrganizationUsage(organization);

    expect(tenantUsage?.features).toContainEqual(expectedFeature);
  });

  it("adds every MCP tool call to the user's count for the day", async () => {
    const organization = await arrangeOrganization("mcp", { userCount: 1 });
    const [user] = organization.users;
    const today = new Date().toISOString().slice(0, 10);
    const mcpToolUsageRepository = app.get(McpToolUsageRepository);

    await runInOrganization(organization, async () => {
      await mcpToolUsageRepository.incrementDailyToolCalls(user.id, today);
      await mcpToolUsageRepository.incrementDailyToolCalls(user.id, today);
      await mcpToolUsageRepository.incrementDailyToolCalls(user.id, today);
    });

    const tenantUsage = await getOrganizationUsage(organization);

    expect(tenantUsage?.features).toContainEqual({
      feature: TENANT_USAGE_FEATURES.MCP,
      usageCount: 3,
      isInUse: true,
      isAvailable: true,
    });
  });

  describe("integration API", () => {
    it("gives a managing organization's key the usage of every organization", async () => {
      const organization = await arrangeOrganization("integration", { userCount: 1 });
      const { apiKey } = await issueIntegrationKey({
        app,
        dbAdmin: context.dbAdmin,
        isManaging: true,
      });

      const response = await getUsageSnapshot(apiKey, TENANT_USAGE_WINDOWS.LAST_7_DAYS).expect(200);

      expect(response.body.data.window).toBe(TENANT_USAGE_WINDOWS.LAST_7_DAYS);
      expect(findTenantUsage(response.body.data.tenants, organization.tenant.id)).toMatchObject({
        tenantId: organization.tenant.id,
        totalUsers: 1,
      });
      expect(
        findTenantUsage(response.body.data.tenants, organization.tenant.id),
      ).not.toHaveProperty("health");
    });

    it("hides usage from non-managing keys when another organization exists", async () => {
      await arrangeOrganization("other", { userCount: 1 });
      const { apiKey } = await issueIntegrationKey({
        app,
        dbAdmin: context.dbAdmin,
        isManaging: false,
      });

      await getUsageSnapshot(apiKey, TENANT_USAGE_WINDOWS.LAST_7_DAYS).expect(404);
    });
  });
});
