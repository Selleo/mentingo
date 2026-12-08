import { EMAIL_TEMPLATE_STATUSES } from "@repo/email-templates";
import {
  AUTOMATION_EMAIL_DELIVERY_STATUSES,
  AUTOMATION_RUN_STATUSES,
  AUTOMATION_STATUSES,
  AUTOMATION_STEP_TYPES,
  AUTOMATION_TEMPLATE_TYPES,
  PERMISSIONS,
} from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { EmailAdapter } from "src/common/emails/adapters/email.adapter";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createUserFactory } from "../../../test/factory/user.factory";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import {
  arrangeDisabledBuiltInAutomations,
  arrangeEnabledAutomation,
  arrangePublishedEmailTemplate,
  buildWelcomeEmailSequence,
  buildWelcomeEmailTemplateBody,
  fetchAutomation,
  fetchAutomationRunDetail,
  publishWelcomeNotification,
} from "../../../test/helpers/automation-execution";
import { assignCustomRoleToUserInTests } from "../../../test/helpers/permission-role-helpers";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { AUTOMATION_EMAIL_DELIVERY_REASON_CODES } from "../automation-execution.constants";

import {
  BODY_WITHOUT_PLACEHOLDERS,
  MAPPED_PLACEHOLDER_NAME,
  SUBJECT_USING_UNMAPPED_PLACEHOLDER,
  TEMPLATE_REMOVAL_CASES,
  TEMPLATE_REMOVALS,
  UNMAPPED_PLACEHOLDER,
  UNMAPPED_PLACEHOLDER_ISSUE,
} from "./email-template-automation-usage.scenarios";

import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import type { INestApplication } from "@nestjs/common";
import type { Static } from "@sinclair/typebox";
import type { automationDefinitionSchema } from "src/automations/schema/automation.schema";
import type { DatabasePg, UUIDType } from "src/common";

type TemplateRemoval = (typeof TEMPLATE_REMOVAL_CASES)[number]["removal"];

describe("Email templates used by automations (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let emailAdapter: EmailTestingAdapter;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    emailAdapter = app.get<EmailAdapter, EmailTestingAdapter>(EmailAdapter);
  });

  beforeEach(async () => {
    emailAdapter.clearEmails();
    await truncateAllTables(dbAdmin, db);
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    await app.close();
  });

  const arrangeAdminCookie = async () => {
    const admin = await runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: "Password123!" })
        .withAdminSettings(db)
        .create({ tenantId }),
    );
    await arrangeDisabledBuiltInAutomations(app, tenantId);

    return cookieFor(admin, app);
  };

  /** An enabled welcome automation whose only email uses a freshly published custom template. */
  const arrangeAutomationSendingCustomTemplate = async () => {
    const adminCookie = await arrangeAdminCookie();
    const template = await arrangePublishedEmailTemplate(app, adminCookie);
    const automation = await arrangeEnabledAutomation(
      app,
      adminCookie,
      buildWelcomeEmailSequence({ type: AUTOMATION_TEMPLATE_TYPES.CUSTOM, id: template.id }),
    );

    return { adminCookie, template, automation };
  };

  const emailTemplatesApi = (cookie: string) => ({
    fetch: (templateId: string) =>
      request(app.getHttpServer()).get(`/api/email-templates/${templateId}`).set("Cookie", cookie),
    update: (templateId: string, body: object) =>
      request(app.getHttpServer())
        .patch(`/api/email-templates/${templateId}`)
        .set("Cookie", cookie)
        .send(body),
    publish: (templateId: string, body: object = {}) =>
      request(app.getHttpServer())
        .post(`/api/email-templates/${templateId}/publish`)
        .set("Cookie", cookie)
        .send(body),
    remove: (templateId: string, removal: TemplateRemoval) =>
      match(removal)
        .with(TEMPLATE_REMOVALS.ARCHIVE, () =>
          request(app.getHttpServer())
            .post(`/api/email-templates/${templateId}/archive`)
            .set("Cookie", cookie),
        )
        .with(TEMPLATE_REMOVALS.DELETE, () =>
          request(app.getHttpServer())
            .delete(`/api/email-templates/${templateId}`)
            .set("Cookie", cookie),
        )
        .exhaustive(),
  });

  const disableAutomation = (cookie: string, automationId: string) =>
    request(app.getHttpServer())
      .post(`/api/automations/${automationId}/disable`)
      .set("Cookie", cookie)
      .expect(201);

  const reviseTemplateWithUnmappedPlaceholder = (cookie: string, templateId: string) => {
    const { placeholders = [] } = buildWelcomeEmailTemplateBody();

    return emailTemplatesApi(cookie)
      .update(templateId, {
        subject: { en: SUBJECT_USING_UNMAPPED_PLACEHOLDER },
        placeholders: [...placeholders, UNMAPPED_PLACEHOLDER],
      })
      .expect(200);
  };

  const removePlaceholdersFromTemplateBody = (cookie: string, templateId: string) =>
    emailTemplatesApi(cookie)
      .update(templateId, {
        content: {
          en: {
            type: "doc",
            version: 1,
            content: [
              {
                type: "text",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: BODY_WITHOUT_PLACEHOLDERS }],
                  },
                ],
              },
            ],
          },
        },
      })
      .expect(200);

  const findEmailMappingNames = (definition: Static<typeof automationDefinitionSchema> | null) =>
    (definition?.workflow.steps ?? []).flatMap((step) =>
      step.type === AUTOMATION_STEP_TYPES.SEND_EMAIL ? Object.keys(step.config.mappings ?? {}) : [],
    );

  describe("removing a template that automations send", () => {
    it.each(TEMPLATE_REMOVAL_CASES)(
      "refuses to $removal the template while an enabled automation sends it",
      async ({ removal }) => {
        const { adminCookie, template, automation } =
          await arrangeAutomationSendingCustomTemplate();

        const response = await emailTemplatesApi(adminCookie).remove(template.id, removal);
        const current = await emailTemplatesApi(adminCookie).fetch(template.id).expect(200);

        expect(response.status).toBe(409);
        expect(response.body).toMatchObject({
          message: "emailTemplates.errors.usedByAutomations",
          automations: [{ id: automation.id, name: automation.name }],
        });
        expect(current.body.data).toMatchObject({
          id: template.id,
          status: EMAIL_TEMPLATE_STATUSES.PUBLISHED,
        });
      },
    );

    it.each(TEMPLATE_REMOVAL_CASES)(
      "lets an admin $removal the template once the automation sending it is disabled",
      async ({ removal, successStatus }) => {
        const { adminCookie, template, automation } =
          await arrangeAutomationSendingCustomTemplate();
        await disableAutomation(adminCookie, automation.id);

        const response = await emailTemplatesApi(adminCookie).remove(template.id, removal);

        expect(response.status).toBe(successStatus);
      },
    );
  });

  describe("publishing a revision that an automation cannot fill", () => {
    it("refuses the publication and names the automation and its unmapped tag", async () => {
      const { adminCookie, template, automation } = await arrangeAutomationSendingCustomTemplate();
      await reviseTemplateWithUnmappedPlaceholder(adminCookie, template.id);

      const response = await emailTemplatesApi(adminCookie).publish(template.id);
      const current = await emailTemplatesApi(adminCookie).fetch(template.id).expect(200);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        message: "emailTemplates.errors.incompatiblePublication",
        automations: [
          {
            id: automation.id,
            name: automation.name,
            issues: [expect.objectContaining(UNMAPPED_PLACEHOLDER_ISSUE)],
          },
        ],
      });
      expect(current.body.data).toMatchObject({
        publicationVersion: template.publicationVersion,
      });
      expect(await fetchAutomation(app, adminCookie, automation.id)).toMatchObject({
        status: AUTOMATION_STATUSES.ENABLED,
        executionVersion: automation.executionVersion,
      });
    });

    it("disables the automation and cancels its queued email when an admin confirms the publication", async () => {
      const { adminCookie, template, automation } = await arrangeAutomationSendingCustomTemplate();
      const learner = await runInTenant(() =>
        createUserFactory(db).withUserSettings(db).create({ tenantId }),
      );
      const [runId] = await publishWelcomeNotification(app, tenantId, [learner]);
      await reviseTemplateWithUnmappedPlaceholder(adminCookie, template.id);

      await emailTemplatesApi(adminCookie)
        .publish(template.id, { confirmedAutomationIds: [automation.id] })
        .expect(201);
      await deliverPendingAutomationEmails(app, tenantId);

      expect(await fetchAutomation(app, adminCookie, automation.id)).toMatchObject({
        status: AUTOMATION_STATUSES.DISABLED,
        executionVersion: automation.executionVersion + 1,
      });
      expect(await fetchAutomationRunDetail(app, adminCookie, runId)).toMatchObject({
        run: { status: AUTOMATION_RUN_STATUSES.CANCELLED, cancelledCount: 1 },
        deliveries: [
          {
            status: AUTOMATION_EMAIL_DELIVERY_STATUSES.CANCELLED,
            reasonCode: AUTOMATION_EMAIL_DELIVERY_REASON_CODES.AUTOMATION_DISABLED,
            attemptCount: 0,
          },
        ],
      });
      expect(emailAdapter.getAllEmails()).toEqual([]);
    });

    it("refuses a confirmed publication from someone who cannot manage automations", async () => {
      const { adminCookie, template, automation } = await arrangeAutomationSendingCustomTemplate();
      const templateEditor = await runInTenant(async () => {
        const editor = await createUserFactory(db)
          .withCredentials({ password: "Password123!" })
          .withUserSettings(db)
          .create({ tenantId });
        await assignCustomRoleToUserInTests(db, editor.id, tenantId, [
          PERMISSIONS.EMAIL_TEMPLATE_MANAGE,
        ]);

        return editor;
      });
      const editorCookie = await cookieFor(templateEditor, app);
      await reviseTemplateWithUnmappedPlaceholder(editorCookie, template.id);

      await emailTemplatesApi(editorCookie)
        .publish(template.id, { confirmedAutomationIds: [automation.id] })
        .expect(403);

      expect(await fetchAutomation(app, adminCookie, automation.id)).toMatchObject({
        status: AUTOMATION_STATUSES.ENABLED,
        executionVersion: automation.executionVersion,
      });
    });
  });

  describe("tags a template stops using", () => {
    it("drops the tag mapping from the automation draft while the live workflow keeps it", async () => {
      const { adminCookie, template, automation } = await arrangeAutomationSendingCustomTemplate();

      await removePlaceholdersFromTemplateBody(adminCookie, template.id);
      const updated = await fetchAutomation(app, adminCookie, automation.id);

      expect(findEmailMappingNames(updated)).toEqual([]);
      expect(findEmailMappingNames(updated.appliedDefinition)).toEqual([MAPPED_PLACEHOLDER_NAME]);
      expect(updated.executionVersion).toBe(automation.executionVersion);
    });

    it("drops the tag mapping from the live workflow once the revision is published", async () => {
      const { adminCookie, template, automation } = await arrangeAutomationSendingCustomTemplate();
      await removePlaceholdersFromTemplateBody(adminCookie, template.id);

      await emailTemplatesApi(adminCookie).publish(template.id).expect(201);
      const updated = await fetchAutomation(app, adminCookie, automation.id);

      expect(findEmailMappingNames(updated.appliedDefinition)).toEqual([]);
      expect(updated).toMatchObject({
        status: AUTOMATION_STATUSES.ENABLED,
        executionVersion: automation.executionVersion + 1,
      });
    });
  });
});
