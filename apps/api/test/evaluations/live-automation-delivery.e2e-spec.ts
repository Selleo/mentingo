import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";

import { AUTOMATION_EVENT_KINDS, SUPPORTED_LANGUAGES } from "@repo/shared";

import { NotificationEvent } from "src/automation-execution/events/notification-event";
import { setupAutomationTestContext } from "src/automations/__tests__/automation-test.helpers";

import { DEFAULT_TEST_TENANT_HOST } from "../helpers/tenant-helpers";

import type { CreatorItem } from "src/live-creators/live-creators.schema";

type CreatorRun = {
  turns: { items: CreatorItem[] }[];
  application?: { targetId?: string };
};

const live = process.env.RUN_LIVE_AUTOMATION_DELIVERY === "1";
const revisedSubject = "Complete your assigned course";

function assertDisposableServices() {
  const database = new URL(process.env.DATABASE_TEST_URL ?? "");
  const provider = new URL(process.env.LUMA_BASE_URL ?? "");
  if (
    !["127.0.0.1", "localhost"].includes(database.hostname) ||
    !/^\/automation_probe_[a-f0-9]+$/.test(database.pathname) ||
    !["127.0.0.1", "localhost"].includes(provider.hostname)
  ) {
    throw new Error(
      "Live automation delivery requires a disposable Core database and loopback Luma",
    );
  }
}

function persistedDraft(items: CreatorItem[]) {
  return items
    .map(({ rationale: _commentary, ...item }) => item)
    .sort((left, right) => left.id.localeCompare(right.id));
}

(live ? describe : describe.skip)("Generated automation delivery through Core", () => {
  let harness: Awaited<ReturnType<typeof setupAutomationTestContext>>;

  beforeAll(async () => {
    assertDisposableServices();
    harness = await setupAutomationTestContext();
    await harness.resetAutomationTestState();
    await harness.app.listen(0, "127.0.0.1");
  }, 120_000);

  afterAll(async () => {
    await harness?.closeAutomationTestContext();
    jest.restoreAllMocks();
  });

  it("applies a live generated workflow and delivers the revised subject only on its true branch", async () => {
    const report = process.env.LIVE_AUTOMATION_REPORT;
    if (!report || !isAbsolute(report))
      throw new Error("An absolute private report path is required");
    const directory = await mkdtemp(join(tmpdir(), "automation-live-"));
    const config = join(directory, "fixture.json");
    try {
      await writeFile(
        config,
        JSON.stringify({
          baseUrl: (await harness.app.getUrl()) + "/api",
          tenantOrigin: DEFAULT_TEST_TENANT_HOST,
          disposableTenant: true,
          actorUserId: harness.admin.id,
          cookieEnv: "LIVE_AUTOMATION_FIXTURE_COOKIE",
          domain: "automations",
          language: SUPPORTED_LANGUAGES.EN,
          instructions: [
            'When a user is assigned to a course, email the event recipient only if the assignment has a deadline. Use a custom English email with subject "Course assignment" and body "Open your learning dashboard to review the course deadline." On the false branch do nothing.',
            'Only change the email subject to "Complete your assigned course". Keep the body, condition, trigger and recipient unchanged.',
          ],
        }),
        { mode: 0o600 },
      );
      await promisify(execFile)(
        process.execPath,
        [
          "--import",
          "tsx",
          resolve(__dirname, "run-live-creators.ts"),
          "--config",
          config,
          "--out",
          report,
          "--apply",
        ],
        {
          env: { ...process.env, LIVE_AUTOMATION_FIXTURE_COOKIE: harness.adminCookie },
          timeout: 240_000,
        },
      );
      const result = JSON.parse(await readFile(report, "utf8")) as CreatorRun;
      const automationId = result.application?.targetId;
      if (!automationId) throw new Error("Core apply did not return an automation ID");

      const expected = persistedDraft(result.turns[0].items).map((item) => {
        if (item.kind !== "emailTemplate") return item;
        const subject = item.value.subject;
        if (!subject || typeof subject !== "object") throw new Error("Missing template subject");
        return { ...item, value: { ...item.value, subject: { ...subject, en: revisedSubject } } };
      });
      expect(persistedDraft(result.turns[1].items)).toEqual(expected);
      await harness.requestAutomationApi("post", `/${automationId}/enable`).expect(201);

      const event = (hasDeadline: boolean) => {
        const welcome = harness.createWelcomeNotificationEvent();
        return new NotificationEvent({
          kind: AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_COURSE,
          occurrenceId: randomUUID(),
          recipients: [
            {
              ...welcome.notificationData.recipients[0],
              eventFields: { has_deadline: hasDeadline },
            },
          ],
        });
      };
      // Emit through the native outbox and capture outgoing mail at the test transport.
      const unmatched = (await harness.publishNotificationAndGetRuns(event(false))).find(
        (run) => run.automationId === automationId,
      );
      if (!unmatched) throw new Error("The generated automation did not evaluate its false branch");
      expect((await harness.getAutomationRun(unmatched.id)).deliveries).toHaveLength(0);

      const matchingEvent = event(true);
      const matching = (await harness.publishNotificationAndGetRuns(matchingEvent)).find(
        (run) => run.automationId === automationId,
      );
      if (!matching) throw new Error("The generated automation did not evaluate its true branch");
      await harness.publishNotificationAndGetRuns(matchingEvent);
      const { deliveries } = await harness.getAutomationRun(matching.id);
      expect(deliveries).toHaveLength(1);
      await harness.deliverAutomationEmail(deliveries[0].id);
      await harness.deliverAutomationEmail(deliveries[0].id);
      const mail = harness.adapter.getAllEmails();
      expect(mail).toHaveLength(1);
      expect(mail[0]).toMatchObject({ to: harness.student.email, subject: revisedSubject });
      expect(mail[0].html).toContain("Open your learning dashboard to review the course deadline.");
      await writeFile(
        report,
        JSON.stringify(
          {
            ...result,
            delivery: {
              falseBranchDeliveries: 0,
              trueBranchDeliveries: mail.length,
              subject: mail[0].subject,
            },
          },
          null,
          2,
        ),
        { mode: 0o600 },
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }, 280_000);
});
