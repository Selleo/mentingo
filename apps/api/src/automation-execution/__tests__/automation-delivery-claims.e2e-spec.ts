import { randomUUID } from "node:crypto";

import {
  AUTOMATION_MAX_EMAIL_DELIVERY_ATTEMPTS,
  AUTOMATION_TEMPLATE_TYPES,
  AUTOMATION_EMAIL_DELIVERY_STATUSES,
  AUTOMATION_RUN_STATUSES,
} from "@repo/shared";
import { Worker } from "bullmq";
import { eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { EmailAdapter } from "src/common/emails/adapters/email.adapter";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { automationEmailDeliveries } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createUserFactory } from "../../../test/factory/user.factory";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import {
  arrangeDisabledBuiltInAutomations,
  arrangeEnabledAutomation,
  arrangePublishedEmailTemplate,
  BUILT_IN_WELCOME_TEMPLATE,
  buildWelcomeEmailSequence,
  fetchAutomationRunDetail,
  publishWelcomeNotification,
  WELCOME_COURSES_LINK,
} from "../../../test/helpers/automation-execution";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { AUTOMATION_INTERRUPTED_DELIVERY_TIMEOUT_MS } from "../automation-execution.constants";
import { AutomationRecoveryAndCleanupCron } from "../automation-recovery-and-cleanup.cron";
import { AutomationEmailDeliveryStateService } from "../services/automation-email-delivery-state.service";

import {
  EMAIL_TEMPLATE_KINDS,
  FIRST_EMAIL_CHANGES,
  INTERRUPTED_DELIVERY_CASES,
  QUEUE_JOB_STATES,
  SEQUENCE_CLAIM_CASES,
} from "./automation-delivery-claims.scenarios";

import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

type SequenceClaimCase = (typeof SEQUENCE_CLAIM_CASES)[number];
type InterruptedDeliveryCase = (typeof INTERRUPTED_DELIVERY_CASES)[number];

/** Recovery sweeps every tenant in the shared test database, so it outgrows the default timeout. */
const RECOVERY_SWEEP_TIMEOUT_MS = 90_000;

describe("Automation email claims (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let emailAdapter: EmailTestingAdapter;
  let queueService: QueueService;
  let manualQueueWorker: Worker | undefined;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    emailAdapter = app.get<EmailAdapter, EmailTestingAdapter>(EmailAdapter);
    queueService = app.get(QueueService);
  });

  beforeEach(async () => {
    emailAdapter.clearEmails();
    await queueService.getQueue(QUEUE_NAMES.AUTOMATION_EMAIL).obliterate({ force: true });
    await truncateAllTables(dbAdmin, db);
  });

  afterEach(async () => {
    await manualQueueWorker?.close(true);
    manualQueueWorker = undefined;
    await queueService.getQueue(QUEUE_NAMES.AUTOMATION_EMAIL).obliterate({ force: true });
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    await app.close();
  });

  const automationEmailQueue = () => queueService.getQueue(QUEUE_NAMES.AUTOMATION_EMAIL);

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

  const arrangeEmailTemplate = (kind: SequenceClaimCase["template"], adminCookie: string) =>
    match(kind)
      .with(EMAIL_TEMPLATE_KINDS.BUILT_IN, async () => BUILT_IN_WELCOME_TEMPLATE)
      .with(EMAIL_TEMPLATE_KINDS.CUSTOM, async () => {
        const template = await arrangePublishedEmailTemplate(app, adminCookie);

        return { type: AUTOMATION_TEMPLATE_TYPES.CUSTOM, id: template.id };
      })
      .exhaustive();

  /** Starts a two-email welcome sequence for the learner and returns its run with both queued emails. */
  const arrangeWelcomeSequenceRun = async (templateKind: SequenceClaimCase["template"]) => {
    const { adminCookie, learner } = await arrangeAdminAndLearner();
    const template = await arrangeEmailTemplate(templateKind, adminCookie);
    await arrangeEnabledAutomation(app, adminCookie, buildWelcomeEmailSequence(template, 2));
    const [runId] = await publishWelcomeNotification(app, tenantId, [learner]);
    const { deliveries } = await fetchAutomationRunDetail(app, adminCookie, runId);
    const [firstEmail, nextEmail] = deliveries;

    return { adminCookie, learner, runId, firstEmail, nextEmail };
  };

  const updateDelivery = (
    deliveryId: UUIDType,
    values: Partial<typeof automationEmailDeliveries.$inferInsert>,
  ) =>
    runInTenant(() =>
      db
        .update(automationEmailDeliveries)
        .set(values)
        .where(eq(automationEmailDeliveries.id, deliveryId)),
    );

  const changeFirstEmail = (change: SequenceClaimCase["change"], deliveryId: UUIDType) =>
    match(change)
      .with(FIRST_EMAIL_CHANGES.QUEUED_AGAINST_EARLIER_PUBLICATION, async () => {
        const [delivery] = await runInTenant(() =>
          db
            .select({ templateVersion: automationEmailDeliveries.templateVersion })
            .from(automationEmailDeliveries)
            .where(eq(automationEmailDeliveries.id, deliveryId)),
        );
        await updateDelivery(deliveryId, { templateVersion: delivery.templateVersion - 1 });
      })
      .with(FIRST_EMAIL_CHANGES.STEP_REMOVED_FROM_WORKFLOW, () =>
        updateDelivery(deliveryId, { stepId: randomUUID() }),
      )
      .with(FIRST_EMAIL_CHANGES.ATTEMPTS_USED_UP, () =>
        updateDelivery(deliveryId, { attemptCount: AUTOMATION_MAX_EMAIL_DELIVERY_ATTEMPTS }),
      )
      .exhaustive();

  const sendQueuedEmails = async () => {
    await deliverPendingAutomationEmails(app, tenantId);
    await deliverPendingAutomationEmails(app, tenantId);
  };

  describe("sending the first email of a sequence", () => {
    it.each(SEQUENCE_CLAIM_CASES)(
      "marks the email $firstEmail.status and the next one $nextEmailStatus when $situation",
      async ({ template, change, firstEmail, nextEmailStatus, runStatus, sentEmailCount }) => {
        const run = await arrangeWelcomeSequenceRun(template);
        await changeFirstEmail(change, run.firstEmail.id);

        await sendQueuedEmails();
        const detail = await fetchAutomationRunDetail(app, run.adminCookie, run.runId);

        expect(detail).toMatchObject({
          run: { status: runStatus },
          deliveries: [
            { id: run.firstEmail.id, ...firstEmail },
            { id: run.nextEmail.id, status: nextEmailStatus },
          ],
        });
        expect(emailAdapter.getAllEmails()).toHaveLength(sentEmailCount);
      },
    );

    it("sends both emails of an unchanged sequence in order", async () => {
      const run = await arrangeWelcomeSequenceRun(EMAIL_TEMPLATE_KINDS.BUILT_IN);

      await sendQueuedEmails();
      const detail = await fetchAutomationRunDetail(app, run.adminCookie, run.runId);

      expect(detail).toMatchObject({
        run: { status: AUTOMATION_RUN_STATUSES.SUCCEEDED, succeededCount: 2 },
        deliveries: [
          { id: run.firstEmail.id, status: AUTOMATION_EMAIL_DELIVERY_STATUSES.SUCCEEDED },
          { id: run.nextEmail.id, status: AUTOMATION_EMAIL_DELIVERY_STATUSES.SUCCEEDED },
        ],
      });
      expect(emailAdapter.getAllEmails()).toEqual([
        expect.objectContaining({
          to: run.learner.email,
          html: expect.stringContaining(WELCOME_COURSES_LINK),
        }),
        expect.objectContaining({
          to: run.learner.email,
          html: expect.stringContaining(WELCOME_COURSES_LINK),
        }),
      ]);
    });
  });

  describe("recovering an email interrupted while it was being sent", () => {
    const interruptFirstEmail = async (deliveryId: UUIDType) => {
      await runInTenant(() =>
        app.get(AutomationEmailDeliveryStateService).claimAutomationEmailDelivery(deliveryId),
      );
      await updateDelivery(deliveryId, {
        claimedAt: new Date(
          Date.now() - AUTOMATION_INTERRUPTED_DELIVERY_TIMEOUT_MS - 60_000,
        ).toISOString(),
      });
    };

    const arrangeQueueJob = (queueJob: InterruptedDeliveryCase["queueJob"]) =>
      match(queueJob)
        .with(QUEUE_JOB_STATES.STILL_RUNNING, async () => {
          manualQueueWorker = new Worker(QUEUE_NAMES.AUTOMATION_EMAIL, null, {
            connection: queueService.getConnection(),
          });
          await manualQueueWorker.getNextJob(randomUUID());
        })
        .with(QUEUE_JOB_STATES.LOST, () => automationEmailQueue().drain(true))
        .exhaustive();

    it.each(INTERRUPTED_DELIVERY_CASES)(
      "leaves the email $expected.status when $situation",
      async ({ queueJob, expected, jobState }) => {
        const run = await arrangeWelcomeSequenceRun(EMAIL_TEMPLATE_KINDS.BUILT_IN);
        await interruptFirstEmail(run.firstEmail.id);
        await arrangeQueueJob(queueJob);

        await app.get(AutomationRecoveryAndCleanupCron).recoverInterruptedAutomationDeliveries();
        const detail = await fetchAutomationRunDetail(app, run.adminCookie, run.runId);
        const job = await automationEmailQueue().getJob(`automation-email-${run.firstEmail.id}`);

        expect(detail.deliveries[0]).toMatchObject({ id: run.firstEmail.id, ...expected });
        expect(await job?.getState()).toBe(jobState);
        expect(emailAdapter.getAllEmails()).toEqual([]);
      },
      RECOVERY_SWEEP_TIMEOUT_MS,
    );
  });
});
