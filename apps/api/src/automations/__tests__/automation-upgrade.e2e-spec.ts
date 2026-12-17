import {
  EMAIL_TEMPLATE_DEFINITIONS_BY_EVENT,
  getBuiltInTemplatePublication,
} from "@repo/email-templates";
import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_MAPPING_TYPES,
  AUTOMATION_NODE_KINDS,
  requireDefined,
} from "@repo/shared";
import { and, eq, inArray, sql } from "drizzle-orm";

import { DefaultAutomationSetupService } from "src/automation-execution/services/default-automation-setup.service";
import { EmailTemplateRenderingService } from "src/email-templates/services/email-template-rendering.service";
import { automationSteps, automations, emailTemplates } from "src/storage/schema";

import { AutomationValidationAndSimulationService } from "../services/automation-validation-and-simulation.service";

import { getFirstEmailStep, setupAutomationTestContext } from "./automation-test.helpers";

import type { AutomationTestContext } from "./automation-test.helpers";
import type { AutomationWorkflowTemplateResponse } from "../schema/automation.schema";
import type { AutomationEventKind } from "@repo/shared";

describe("Automation upgrade compatibility (e2e)", () => {
  let t: AutomationTestContext;

  beforeAll(async () => {
    t = await setupAutomationTestContext();
  });
  beforeEach(async () => {
    await t.resetAutomationTestState();
  });
  afterAll(async () => {
    await t?.closeAutomationTestContext();
  });

  it.each(["welcome", "admin_overdue_courses"] as const)(
    "preserves a legacy published %s override before provisioning and on repeated startup",
    async (event) => {
      await t.runAsTenant(t.defaultTenantId, async () => {
        await t.db.delete(automations);
        const legacy = EMAIL_TEMPLATE_DEFINITIONS_BY_EVENT[event];
        const [template] = await t.db
          .insert(emailTemplates)
          .values({
            tenantId: t.defaultTenantId,
            event,
            name: { en: "Existing custom notification" },
            subject: { en: "Existing custom subject" },
            content: { en: requireDefined(legacy.defaultDocuments.en, "Missing English document") },
            baseLanguage: "en",
            availableLocales: ["en"],
            status: "published",
            publishedAt: "2026-01-01T00:00:00.000Z",
          })
          .returning();
        const setup = t.app.get(DefaultAutomationSetupService);
        await setup.ensureTenantDefaultAutomations();
        const [migrated] = await t.db
          .select()
          .from(emailTemplates)
          .where(eq(emailTemplates.id, template.id));
        expect(migrated).toMatchObject({
          subject: template.subject,
          content: template.content,
          publishedAt: template.publishedAt,
          publicationVersion: 1,
          triggerEventKind: event,
          publication: { subject: template.subject, content: template.content },
        });
        expect(migrated.placeholders.length).toBeGreaterThan(0);
        const [defaultAutomation] = await t.db
          .select()
          .from(automations)
          .where(eq(automations.builtInKey, event));
        const record = await t.getAutomation(defaultAutomation.id);
        await expect(
          t.app
            .get(AutomationValidationAndSimulationService)
            .collectAutomationReadinessIssues(record.workflow),
        ).resolves.toEqual([]);
        const email = getFirstEmailStep(record);
        expect(email.config.template).toEqual({ type: "custom", id: template.id });
        if (event === "admin_overdue_courses") {
          expect(email.config.mappings?.courses).toEqual({
            type: "event_field",
            field: "overdue_courses_summary",
          });
        }
        const rendered = await t.app.get(EmailTemplateRenderingService).renderMappedEmailTemplate(
          t.defaultTenantId,
          { type: "custom", id: template.id },
          "en",
          {
            courses_link: "https://academy.example/courses",
            courses: "Preserved overdue summary",
          },
          { companyName: "Academy", primaryColor: "#123456" },
        );
        expect(rendered.subject).toBe("Existing custom subject");
        expect(rendered.html).toContain("https://academy.example/courses");
        if (event === "admin_overdue_courses")
          expect(rendered.html).toContain("Preserved overdue summary");

        await setup.ensureTenantDefaultAutomations();
        expect(
          (await t.db.select().from(emailTemplates).where(eq(emailTemplates.id, template.id)))[0],
        ).toEqual(migrated);
        expect(await t.getAutomation(defaultAutomation.id)).toEqual(record);
      });
    },
  );

  it("starts with automations stored before the discussion emails had unsubscribe links", async () => {
    const setup = t.app.get(DefaultAutomationSetupService);
    const stepsOf = (
      eventKind: AutomationEventKind,
      nodeKind: (typeof AUTOMATION_NODE_KINDS)[keyof typeof AUTOMATION_NODE_KINDS],
    ) =>
      and(
        inArray(
          automationSteps.automationId,
          t.db
            .select({ id: automations.id })
            .from(automations)
            .where(eq(automations.builtInKey, eventKind)),
        ),
        eq(automationSteps.nodeKind, nodeKind),
      );
    const emailStepsOf = (eventKind: AutomationEventKind) =>
      stepsOf(eventKind, AUTOMATION_NODE_KINDS.ACTION);
    const mappingsOf = async (eventKind: AutomationEventKind) => {
      const steps = await t.runAsTenant(t.defaultTenantId, () =>
        t.db
          .select({
            mappings: sql<Record<string, unknown>>`${automationSteps.configuration}->'mappings'`,
          })
          .from(automationSteps)
          .where(emailStepsOf(eventKind)),
      );

      return steps.map(({ mappings }) => mappings);
    };
    const staticMapping = (value: string) => ({ type: AUTOMATION_MAPPING_TYPES.STATIC, value });
    const eventField = (field: string) => ({ type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field });
    const setConfiguration = (path: string, value: unknown) =>
      sql`jsonb_set(${automationSteps.configuration}, ${path}, ${JSON.stringify(
        value,
      )}::text::jsonb)`;

    await t.runAsTenant(t.defaultTenantId, async () => {
      await setup.ensureTenantDefaultAutomations();
      await t.db
        .update(automationSteps)
        .set({
          configuration: sql`${automationSteps.configuration} #- '{mappings,unsubscribe_link}' #- '{mappings,unfollow_link}'`,
        })
        .where(eq(automationSteps.nodeKind, AUTOMATION_NODE_KINDS.ACTION));

      await t.db
        .update(automationSteps)
        .set({
          configuration: setConfiguration(
            "{mappings,course_link}",
            staticMapping("https://academy.example"),
          ),
        })
        .where(emailStepsOf(AUTOMATION_EVENT_KINDS.COURSE_CHAT_MENTION));

      await t.db
        .update(automationSteps)
        .set({ configuration: setConfiguration("{name}", AUTOMATION_EVENT_KINDS.ANNOUNCEMENT) })
        .where(stepsOf(AUTOMATION_EVENT_KINDS.FORUM_MENTION, AUTOMATION_NODE_KINDS.TRIGGER));
      await t.db
        .update(automationSteps)
        .set({
          configuration: setConfiguration("{mappings}", {
            authorFullName: staticMapping("Mentingo"),
            topic_title: staticMapping("News"),
            message: staticMapping("See the latest announcement."),
            topic_link: staticMapping("https://academy.example/notifications"),
          }),
        })
        .where(emailStepsOf(AUTOMATION_EVENT_KINDS.FORUM_MENTION));
    });

    await setup.ensureDefaultAutomationsForAllTenants();

    expect(await mappingsOf(AUTOMATION_EVENT_KINDS.COURSE_CHAT_MENTION)).toEqual(
      Array(2).fill(
        expect.objectContaining({
          course_link: staticMapping("https://academy.example"),
          unsubscribe_link: eventField("unsubscribe_link"),
        }),
      ),
    );
    expect(await mappingsOf(AUTOMATION_EVENT_KINDS.DISCUSSION_REPLY)).toEqual(
      Array(2).fill(
        expect.objectContaining({
          unfollow_link: eventField("unfollow_link"),
          unsubscribe_link: eventField("unsubscribe_link"),
        }),
      ),
    );
    expect(await mappingsOf(AUTOMATION_EVENT_KINDS.FORUM_MENTION)).toEqual(
      Array(2).fill(
        expect.objectContaining({
          unsubscribe_link: staticMapping("https://tenant.local/settings"),
        }),
      ),
    );
  });

  it("applies and enables an account email with an unfinished secondary translation", async () => {
    const publication = getBuiltInTemplatePublication("password_recovery");
    const template = await t.createEmailTemplate({
      name: publication.name,
      placeholders: publication.placeholders,
      baseLanguage: publication.baseLanguage,
      subject: { en: requireDefined(publication.subject.en, "Missing English subject"), pl: "" },
      content: {
        en: requireDefined(publication.content.en, "Missing English content"),
        pl: { type: "doc", version: 1, content: [] },
      },
    });
    await t.requestEmailTemplateApi("post", `/${template.id}/publish`).expect(201);
    const catalog = (await t.requestAutomationApi("get", "/workflow-templates").expect(200)).body
      .data as AutomationWorkflowTemplateResponse[];
    const { definition } = requireDefined(
      catalog.find(({ key }) => key === "password_recovery"),
      "Missing password_recovery workflow template",
    );
    getFirstEmailStep(definition).config.template = { type: "custom", id: template.id };
    const automation = await t.createAutomation(definition);
    await t.requestAutomationApi("post", `/${automation.id}/apply`).expect(201);
    await t.requestAutomationApi("post", `/${automation.id}/enable`).expect(201);
  });
});
