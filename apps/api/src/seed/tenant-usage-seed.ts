import { createHash } from "node:crypto";

import { faker } from "@faker-js/faker";
import {
  ACTIVITY_LOG_ACTION_TYPES,
  AI_CONVERSATION_SOURCES,
  ASSISTANT_MESSAGE_ROLES,
  EMAIL_LOGIN_METHODS,
  OAUTH_LOGIN_METHODS,
  SYSTEM_ROLE_SLUGS,
  type ActivityLogActionType,
  type AiConversationSource,
} from "@repo/shared";
import * as dotenv from "dotenv";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { chunk } from "lodash";
import postgres from "postgres";
import { match } from "ts-pattern";

import {
  activityLogs,
  assistantMessages,
  assistantThreads,
  integrationApiKeys,
  mcpToolUsageDays,
  tenants,
  users,
} from "../storage/schema";
import { settingsToJSONBuildObject } from "../utils/settings-to-json-build-object";

import {
  addEmailSuffix,
  assignSystemRoleToUser,
  ensureSeedTenant,
  getSeedTenantOrigins,
  getTenantEmailSuffix,
  seedSystemRolesForTenant,
} from "./seed-helpers";
import {
  SEEDED_TENANT_USAGE_PROFILES,
  TENANT_USAGE_DEMO_ORGANIZATIONS,
  TENANT_USAGE_SEED_DAYS_PER_MONTH,
  TENANT_USAGE_SEED_FEATURE_EVENTS_PER_ACTIVE_USER_PER_MONTH,
  TENANT_USAGE_SEED_FEATURES,
  TENANT_USAGE_SEED_HISTORY_DAYS,
  TENANT_USAGE_SEED_MARKER_EMAIL,
  TENANT_USAGE_SEED_MAX_MCP_TOOL_CALLS_PER_DAY,
  TENANT_USAGE_SEED_PROFILE_SETTINGS,
  TENANT_USAGE_SEED_RANDOM_SEED,
  TENANT_USAGE_SEED_RECENT_DAYS,
  TENANT_USAGE_SEED_SSO_LOGIN_SHARE,
} from "./tenant-usage-seed-data";

import type {
  TenantUsageSeedFeature,
  TenantUsageSeedProfile,
  TenantUsageSeedProfileSettings,
} from "./tenant-usage-seed-data";
import type { DatabasePg, UUIDType } from "../common";
import type { InferInsertModel, SQL } from "drizzle-orm";

dotenv.config({ path: "./.env" });

const connectionString = process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL not found on .env");
}

const INSERT_BATCH_SIZE = 500;
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;

const sqlConnect = postgres(connectionString);
const seedDb = drizzle(sqlConnect) as DatabasePg;

type Participant = { id: UUIDType; email: string };

type ActivityPeriod = {
  newestDaysAgo: number;
  oldestDaysAgo: number;
  activeParticipants: Participant[];
};

type SeedTenant = { id: UUIDType; origin: string };

/** Metadata is built in SQL, as the activity log service stores it. */
type ActivityLogSeedRow = Omit<InferInsertModel<typeof activityLogs>, "metadata"> & {
  metadata: SQL;
};

/**
 * Adds usage history, read by Mission Control through the integration API, on top of tenants
 * seeded with `pnpm db:seed`: each seeded tenant gets a usage profile (thriving, declining,
 * dormant) and two demo organizations are added. Activity spans 180 days, so every window and its
 * trend has data. Nothing is deleted; a tenant that already has the data is skipped, and each
 * tenant is seeded in one transaction.
 */
async function seedTenantUsage() {
  faker.seed(TENANT_USAGE_SEED_RANDOM_SEED);

  try {
    const seededOrigins = getSeedTenantOrigins();

    for (const [index, origin] of seededOrigins.entries()) {
      const profile = SEEDED_TENANT_USAGE_PROFILES[index % SEEDED_TENANT_USAGE_PROFILES.length];
      await seedExistingTenantUsage(origin, profile);
    }

    for (const organization of TENANT_USAGE_DEMO_ORGANIZATIONS) {
      await seedDemoOrganizationUsage(organization);
    }
  } finally {
    await sqlConnect.end();
  }
}

async function seedExistingTenantUsage(origin: string, profile: TenantUsageSeedProfile) {
  const [tenant] = await seedDb.select().from(tenants).where(eq(tenants.host, origin));
  if (!tenant) {
    console.log(`⏭️  ${origin}: tenant not found, run pnpm db:seed first`);
    return;
  }

  await seedDb.transaction((transaction) =>
    seedUsageHistory(transaction, { id: tenant.id, origin }, profile),
  );
}

async function seedDemoOrganizationUsage({
  name,
  host,
  profile,
}: (typeof TENANT_USAGE_DEMO_ORGANIZATIONS)[number]) {
  await seedDb.transaction(async (transaction) => {
    const tenant = await ensureSeedTenant(transaction, { name, host });
    await seedSystemRolesForTenant(transaction, tenant.id);
    await seedUsageHistory(transaction, { id: tenant.id, origin: host }, profile);
  });
}

async function seedUsageHistory(
  db: DatabasePg,
  tenant: SeedTenant,
  profile: TenantUsageSeedProfile,
) {
  const emailSuffix = getTenantEmailSuffix(tenant.origin);
  const markerEmail = addEmailSuffix(TENANT_USAGE_SEED_MARKER_EMAIL, emailSuffix);

  const [alreadySeeded] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, tenant.id), eq(users.email, markerEmail)));
  if (alreadySeeded) {
    console.log(`⏭️  ${tenant.origin}: usage data already seeded`);
    return;
  }

  const settings = TENANT_USAGE_SEED_PROFILE_SETTINGS[profile];
  const participants = await createParticipants(db, tenant.id, emailSuffix, settings);
  const periods = buildActivityPeriods(participants, settings);

  const activities = periods.flatMap((period) =>
    buildPeriodActivities(tenant.id, period, settings),
  );
  await insertInBatches(activities, (batch) => db.insert(activityLogs).values(batch));

  for (const feature of settings.features) {
    await seedFeatureUsage(db, tenant.id, feature, periods);
  }

  console.log(
    `✅ ${tenant.origin}: ${profile} usage with ${participants.length} participants and ${activities.length} activities`,
  );
}

async function createParticipants(
  db: DatabasePg,
  tenantId: UUIDType,
  emailSuffix: string,
  { participantCount }: TenantUsageSeedProfileSettings,
): Promise<Participant[]> {
  const participants: Participant[] = [];

  for (let index = 1; index <= participantCount; index++) {
    const [participant] = await db
      .insert(users)
      .values({
        email: addEmailSuffix(`user+usage+${index}@example.com`, emailSuffix),
        firstName: faker.person.firstName(),
        lastName: faker.person.lastName(),
        tenantId,
      })
      .returning({ id: users.id, email: users.email });
    await assignSystemRoleToUser(db, participant.id, tenantId, SYSTEM_ROLE_SLUGS.STUDENT);
    participants.push(participant);
  }

  return participants;
}

/** The last 30 days and the rest of the history, each with its own share of active participants. */
function buildActivityPeriods(
  participants: Participant[],
  { recentActiveShare, earlierActiveShare }: TenantUsageSeedProfileSettings,
): ActivityPeriod[] {
  const takeShare = (share: number) =>
    participants.slice(0, Math.max(1, Math.round(participants.length * share)));

  return [
    {
      newestDaysAgo: 0,
      oldestDaysAgo: TENANT_USAGE_SEED_RECENT_DAYS,
      activeParticipants: takeShare(recentActiveShare),
    },
    {
      newestDaysAgo: TENANT_USAGE_SEED_RECENT_DAYS,
      oldestDaysAgo: TENANT_USAGE_SEED_HISTORY_DAYS,
      activeParticipants: takeShare(earlierActiveShare),
    },
  ];
}

function buildPeriodActivities(
  tenantId: UUIDType,
  period: ActivityPeriod,
  settings: TenantUsageSeedProfileSettings,
): ActivityLogSeedRow[] {
  const periodDays = period.oldestDaysAgo - period.newestDaysAgo;
  const usesSso = settings.features.includes(TENANT_USAGE_SEED_FEATURES.SSO);

  return period.activeParticipants.flatMap((participant) => {
    const buildActivities = (count: number, buildActivity: () => ActivityLogSeedRow) =>
      Array.from({ length: countEvents(count) }, buildActivity);
    const atRandomTime = (actionType: ActivityLogActionType, context?: Record<string, string>) =>
      buildActivityLog(tenantId, participant, actionType, randomDateIn(period), context);

    return [
      ...buildActivities((settings.weeklyLoginsPerActiveUser * periodDays) / DAYS_PER_WEEK, () =>
        atRandomTime(ACTIVITY_LOG_ACTION_TYPES.LOGIN, { method: pickLoginMethod(usesSso) }),
      ),
      ...buildActivities(perMonth(settings.monthlyCourseStartsPerActiveUser, periodDays), () =>
        atRandomTime(ACTIVITY_LOG_ACTION_TYPES.ENROLL_COURSE),
      ),
      ...buildActivities(perMonth(settings.monthlyCourseStartsPerActiveUser, periodDays), () =>
        atRandomTime(ACTIVITY_LOG_ACTION_TYPES.START_COURSE),
      ),
      ...buildActivities(perMonth(settings.monthlyCourseCompletionsPerActiveUser, periodDays), () =>
        atRandomTime(ACTIVITY_LOG_ACTION_TYPES.COMPLETE_COURSE),
      ),
    ];
  });
}

function buildActivityLog(
  tenantId: UUIDType,
  participant: Participant,
  actionType: ActivityLogActionType,
  occurredAt: Date,
  context?: Record<string, string>,
): ActivityLogSeedRow {
  return {
    tenantId,
    actorId: participant.id,
    actorEmail: participant.email,
    actorRole: SYSTEM_ROLE_SLUGS.STUDENT,
    actionType,
    metadata: settingsToJSONBuildObject({ operation: actionType, context: context ?? null }),
    createdAt: occurredAt.toISOString(),
  };
}

async function seedFeatureUsage(
  db: DatabasePg,
  tenantId: UUIDType,
  feature: TenantUsageSeedFeature,
  periods: ActivityPeriod[],
) {
  await match(feature)
    .with(TENANT_USAGE_SEED_FEATURES.MCP, () => seedMcpToolUsage(db, tenantId, periods))
    .with(TENANT_USAGE_SEED_FEATURES.AI_ASSISTANT, () =>
      seedAssistantConversations(db, tenantId, AI_CONVERSATION_SOURCES.MENTINGO, periods),
    )
    .with(TENANT_USAGE_SEED_FEATURES.SLACK_BOT, () =>
      seedAssistantConversations(db, tenantId, AI_CONVERSATION_SOURCES.SLACK, periods),
    )
    .with(TENANT_USAGE_SEED_FEATURES.SCORM, () =>
      seedFeatureActivities(db, tenantId, ACTIVITY_LOG_ACTION_TYPES.PLAY_SCORM, periods),
    )
    .with(TENANT_USAGE_SEED_FEATURES.LEARNING_PATHS, () =>
      seedFeatureActivities(db, tenantId, ACTIVITY_LOG_ACTION_TYPES.START_LEARNING_PATH, periods),
    )
    .with(TENANT_USAGE_SEED_FEATURES.INTEGRATION_API, () =>
      seedUsedIntegrationKey(db, tenantId, periods),
    )
    // SSO usage comes from the login method chosen while building logins.
    .with(TENANT_USAGE_SEED_FEATURES.SSO, async () => undefined)
    .exhaustive();
}

async function seedMcpToolUsage(db: DatabasePg, tenantId: UUIDType, periods: ActivityPeriod[]) {
  const usageDays = periods.flatMap((period) =>
    period.activeParticipants.flatMap((participant) => {
      const periodDays = period.oldestDaysAgo - period.newestDaysAgo;
      const usageDates = new Set(
        Array.from({ length: countFeatureEvents(periodDays) }, () =>
          randomDateIn(period).toISOString().slice(0, 10),
        ),
      );

      return [...usageDates].map((usageDate) => ({
        tenantId,
        userId: participant.id,
        usageDate,
        toolCallCount: faker.number.int({
          min: 1,
          max: TENANT_USAGE_SEED_MAX_MCP_TOOL_CALLS_PER_DAY,
        }),
      }));
    }),
  );

  await insertInBatches(usageDays, (batch) =>
    db.insert(mcpToolUsageDays).values(batch).onConflictDoNothing(),
  );
}

async function seedAssistantConversations(
  db: DatabasePg,
  tenantId: UUIDType,
  source: AiConversationSource,
  periods: ActivityPeriod[],
) {
  for (const period of periods) {
    const periodDays = period.oldestDaysAgo - period.newestDaysAgo;

    for (const participant of period.activeParticipants) {
      const [thread] = await db
        .insert(assistantThreads)
        .values({
          tenantId,
          userId: participant.id,
          source,
          externalThreadKey: faker.string.uuid(),
          externalIntegrationId: faker.string.uuid(),
        })
        .returning({ id: assistantThreads.id });

      const messages = Array.from({ length: countFeatureEvents(periodDays) }).flatMap(() => {
        const askedAt = randomDateIn(period);

        return [
          { role: ASSISTANT_MESSAGE_ROLES.USER, createdAt: askedAt },
          {
            role: ASSISTANT_MESSAGE_ROLES.ASSISTANT,
            createdAt: new Date(askedAt.getTime() + 5000),
          },
        ].map(({ role, createdAt }) => ({
          tenantId,
          threadId: thread.id,
          role,
          text: faker.lorem.sentence(),
          createdAt: createdAt.toISOString(),
        }));
      });

      await insertInBatches(messages, (batch) => db.insert(assistantMessages).values(batch));
    }
  }
}

async function seedFeatureActivities(
  db: DatabasePg,
  tenantId: UUIDType,
  actionType: ActivityLogActionType,
  periods: ActivityPeriod[],
) {
  const activities = periods.flatMap((period) => {
    const periodDays = period.oldestDaysAgo - period.newestDaysAgo;

    return period.activeParticipants.flatMap((participant) =>
      Array.from({ length: countFeatureEvents(periodDays) }, () =>
        buildActivityLog(tenantId, participant, actionType, randomDateIn(period)),
      ),
    );
  });

  await insertInBatches(activities, (batch) => db.insert(activityLogs).values(batch));
}

/** A demo key that was used recently; it has no usable secret, only a random hash. */
async function seedUsedIntegrationKey(
  db: DatabasePg,
  tenantId: UUIDType,
  [recentPeriod]: ActivityPeriod[],
) {
  const [creator] = recentPeriod.activeParticipants;

  await db.insert(integrationApiKeys).values({
    tenantId,
    name: "Usage demo key",
    keyPrefix: faker.string.alphanumeric(8),
    keyHash: createHash("sha256").update(faker.string.uuid()).digest("hex"),
    createdByUserId: creator.id,
    lastUsedAt: randomDateIn(recentPeriod).toISOString(),
  });
}

function pickLoginMethod(usesSso: boolean) {
  if (usesSso && faker.number.float() < TENANT_USAGE_SEED_SSO_LOGIN_SHARE) {
    return OAUTH_LOGIN_METHODS.GOOGLE;
  }

  return EMAIL_LOGIN_METHODS.PASSWORD;
}

const perMonth = (monthlyCount: number, periodDays: number) =>
  (monthlyCount * periodDays) / TENANT_USAGE_SEED_DAYS_PER_MONTH;

const countFeatureEvents = (periodDays: number) =>
  countEvents(perMonth(TENANT_USAGE_SEED_FEATURE_EVENTS_PER_ACTIVE_USER_PER_MONTH, periodDays));

/** Rounds an expected number of events randomly, so fractional rates still produce events. */
function countEvents(expectedCount: number) {
  const wholeEvents = Math.floor(expectedCount);
  const hasExtraEvent = faker.number.float() < expectedCount - wholeEvents;

  return wholeEvents + Number(hasExtraEvent);
}

function randomDateIn({ newestDaysAgo, oldestDaysAgo }: ActivityPeriod) {
  const daysAgo = faker.number.float({ min: newestDaysAgo, max: oldestDaysAgo });

  return new Date(Date.now() - daysAgo * DAY_IN_MS);
}

async function insertInBatches<T>(rows: T[], insertBatch: (batch: T[]) => Promise<unknown>) {
  for (const batch of chunk(rows, INSERT_BATCH_SIZE)) {
    await insertBatch(batch);
  }
}

seedTenantUsage()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
