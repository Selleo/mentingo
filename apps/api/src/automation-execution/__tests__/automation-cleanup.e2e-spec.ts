import { AUTOMATION_EVENT_KINDS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { EmailAdapter } from "src/common/emails/adapters/email.adapter";
import { automationRuns, notificationAccountActionIntents } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createNotificationAccountActionIntentFactory } from "../../../test/factory/notification-account-action-intent.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import {
  arrangeDisabledBuiltInAutomations,
  arrangeEnabledAutomation,
  arrangeEnabledBuiltInAutomation,
  buildWelcomeEmailSequence,
  publishPasswordRecoveryNotification,
  publishWelcomeNotification,
} from "../../../test/helpers/automation-execution";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { dispatchOutbox } from "../../../test/helpers/wait-for-outbox";
import { AutomationRecoveryAndCleanupCron } from "../automation-recovery-and-cleanup.cron";

import {
  ACCOUNT_LINK_RETENTION_CASES,
  ACCOUNT_LINK_USAGES,
  CLEANUP_OUTCOMES,
  RESET_EMAIL_OUTCOMES,
  RESET_LINK_TOKEN_CASES,
  RUN_PROGRESS,
  RUN_RETENTION_CASES,
} from "./automation-cleanup.scenarios";

import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { Email } from "src/common/emails/email.interface";

type AccountLinkUsage = (typeof ACCOUNT_LINK_RETENTION_CASES)[number]["usage"];
type ResetEmailOutcome = (typeof RESET_LINK_TOKEN_CASES)[number]["outcome"];
type RunProgress = (typeof RUN_RETENTION_CASES)[number]["progress"];
type CleanupOutcome = (typeof RUN_RETENTION_CASES)[number]["cleanup"];

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_IN_MS).toISOString();

describe("Automation history and account-link cleanup (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let emailAdapter: EmailTestingAdapter;
  let emailTransport: jest.SpyInstance<Promise<void>, [Email]>;
  let deliverToTestInbox: (email: Email) => Promise<void>;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    emailAdapter = app.get<EmailAdapter, EmailTestingAdapter>(EmailAdapter);
    deliverToTestInbox = emailAdapter.sendMail.bind(emailAdapter);
    emailTransport = jest.spyOn(emailAdapter, "sendMail");
  });

  beforeEach(async () => {
    emailTransport.mockReset();
    emailTransport.mockImplementation(deliverToTestInbox);
    emailAdapter.clearEmails();
    await truncateAllTables(dbAdmin, db);
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    emailTransport.mockRestore();
    await app.close();
  });

  const arrangeAdminAndLearner = async () => {
    const admin = await runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: "Password123!" })
        .withAdminSettings(db)
        .create({ tenantId }),
    );
    const learner = await runInTenant(() =>
      createUserFactory(db).withUserSettings(db).create({ tenantId }),
    );
    await arrangeDisabledBuiltInAutomations(app, tenantId);

    return { adminCookie: await cookieFor(admin, app), learner };
  };

  /** A learner's not-yet-prepared password reset link, sent by the enabled password-recovery automation. */
  const arrangeResetLinkRequest = async () => {
    const { adminCookie, learner } = await arrangeAdminAndLearner();
    await arrangeEnabledBuiltInAutomation(
      app,
      adminCookie,
      tenantId,
      AUTOMATION_EVENT_KINDS.PASSWORD_RECOVERY,
    );
    const intent = await runInTenant(() =>
      createNotificationAccountActionIntentFactory(db).create({ userId: learner.id }),
    );

    return { learner, intentId: intent.id };
  };

  const arrangeAccountLinkUsage = async (usage: AccountLinkUsage) => {
    const { learner, intentId } = await arrangeResetLinkRequest();
    const publishResetEmail = () =>
      publishPasswordRecoveryNotification(app, tenantId, learner, intentId);

    await match(usage)
      .with(ACCOUNT_LINK_USAGES.UNUSED, async () => undefined)
      .with(ACCOUNT_LINK_USAGES.WAITING_IN_UNDISPATCHED_NOTIFICATION, publishResetEmail)
      .with(ACCOUNT_LINK_USAGES.WAITING_IN_QUEUED_EMAIL, async () => {
        await publishResetEmail();
        await dispatchOutbox(app);
      })
      .with(ACCOUNT_LINK_USAGES.SENT, async () => {
        await publishResetEmail();
        await deliverPendingAutomationEmails(app, tenantId);
      })
      .exhaustive();

    return intentId;
  };

  const sendResetEmail = (outcome: ResetEmailOutcome) =>
    match(outcome)
      .with(RESET_EMAIL_OUTCOMES.SENT, () => deliverPendingAutomationEmails(app, tenantId))
      .with(RESET_EMAIL_OUTCOMES.AWAITING_RETRY, () => {
        emailTransport.mockRejectedValueOnce(new Error("Mail provider unavailable"));

        return deliverPendingAutomationEmails(app, tenantId, true);
      })
      .exhaustive();

  const findAccountLink = async (intentId: UUIDType) => {
    const [intent] = await runInTenant(() =>
      db
        .select({
          id: notificationAccountActionIntents.id,
          encryptedToken: notificationAccountActionIntents.encryptedToken,
        })
        .from(notificationAccountActionIntents)
        .where(eq(notificationAccountActionIntents.id, intentId)),
    );

    return intent;
  };

  const ageAccountLink = (intentId: UUIDType, ageInDays: number) =>
    runInTenant(() =>
      db
        .update(notificationAccountActionIntents)
        .set({ createdAt: daysAgo(ageInDays) })
        .where(eq(notificationAccountActionIntents.id, intentId)),
    );

  const arrangeWelcomeRun = async (progress: RunProgress, ageInDays: number) => {
    const { adminCookie, learner } = await arrangeAdminAndLearner();
    await arrangeEnabledAutomation(app, adminCookie, buildWelcomeEmailSequence());
    const [runId] = await publishWelcomeNotification(app, tenantId, [learner]);

    await match(progress)
      .with(RUN_PROGRESS.FINISHED, async () => {
        await deliverPendingAutomationEmails(app, tenantId);
        await runInTenant(() =>
          db
            .update(automationRuns)
            .set({ createdAt: daysAgo(ageInDays), completedAt: daysAgo(ageInDays) })
            .where(eq(automationRuns.id, runId)),
        );
      })
      .with(RUN_PROGRESS.STILL_SENDING, () =>
        runInTenant(() =>
          db
            .update(automationRuns)
            .set({ createdAt: daysAgo(ageInDays) })
            .where(eq(automationRuns.id, runId)),
        ),
      )
      .exhaustive();

    return { adminCookie, runId };
  };

  const isKeptAfter = (cleanup: CleanupOutcome) =>
    match(cleanup)
      .with(CLEANUP_OUTCOMES.KEEPS, () => true)
      .with(CLEANUP_OUTCOMES.REMOVES, () => false)
      .exhaustive();

  const runDailyCleanup = () =>
    app.get(AutomationRecoveryAndCleanupCron).purgeExpiredAutomationRuns();

  describe("password reset links prepared for automation emails", () => {
    it.each(ACCOUNT_LINK_RETENTION_CASES)(
      "$cleanup the reset link when $situation",
      async ({ usage, ageInDays, cleanup }) => {
        const intentId = await arrangeAccountLinkUsage(usage);
        await ageAccountLink(intentId, ageInDays);

        await runDailyCleanup();

        expect(Boolean(await findAccountLink(intentId))).toBe(isKeptAfter(cleanup));
      },
    );

    it.each(RESET_LINK_TOKEN_CASES)(
      "$cleanup the encrypted reset token once the email is $outcome",
      async ({ outcome, cleanup, sentEmailCount }) => {
        const { learner, intentId } = await arrangeResetLinkRequest();
        await publishPasswordRecoveryNotification(app, tenantId, learner, intentId);
        await sendResetEmail(outcome);

        await runDailyCleanup();
        const accountLink = await findAccountLink(intentId);

        expect(accountLink).toEqual({
          id: intentId,
          encryptedToken: isKeptAfter(cleanup) ? expect.any(Object) : null,
        });
        expect(emailAdapter.getAllEmails()).toEqual(
          Array.from({ length: sentEmailCount }, () =>
            expect.objectContaining({ to: learner.email }),
          ),
        );
      },
    );
  });

  describe("automation run history", () => {
    it.each(RUN_RETENTION_CASES)(
      "$cleanup the run from history when $situation",
      async ({ progress, ageInDays, cleanup }) => {
        const { adminCookie, runId } = await arrangeWelcomeRun(progress, ageInDays);

        await runDailyCleanup();
        const response = await request(app.getHttpServer())
          .get(`/api/automation-runs/${runId}`)
          .set("Cookie", adminCookie);

        expect(response.status).toBe(isKeptAfter(cleanup) ? 200 : 404);
      },
    );
  });
});
