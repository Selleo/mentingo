import { randomUUID } from "node:crypto";

import { getBuiltInTemplatePublication } from "@repo/email-templates";
import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_MAPPING_TYPES,
  AUTOMATION_STATUSES,
  AUTOMATION_STEP_TYPES,
  AUTOMATION_TEMPLATE_TYPES,
  BUILT_IN_EMAIL_TEMPLATE_KEYS,
  SUPPORTED_LANGUAGES,
  type AutomationDefinition,
  type AutomationEventKind,
  type AutomationStep,
  type AutomationTemplateReference,
} from "@repo/shared";
import { Value } from "@sinclair/typebox/value";
import { eq, isNotNull } from "drizzle-orm";
import request from "supertest";

import { NotificationEvent } from "src/automation-execution/events/notification-event";
import { DefaultAutomationSetupService } from "src/automation-execution/services/default-automation-setup.service";
import {
  automationRunDetailSchema,
  automationSchema,
} from "src/automations/schema/automation.schema";
import { emailTemplateSchema } from "src/email-templates/schemas/email-template.schema";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { DB } from "src/storage/db/db.providers";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { automationRuns, automations } from "src/storage/schema";

import { dispatchOutbox } from "./wait-for-outbox";

import type { INestApplication } from "@nestjs/common";
import type { TSchema, Static } from "@sinclair/typebox";
import type { DatabasePg, UUIDType } from "src/common";
import type { CreateEmailTemplateBody } from "src/email-templates/schemas/email-template.schema";

export const WELCOME_COURSES_LINK = "https://academy.example/courses";

export const BUILT_IN_WELCOME_TEMPLATE: AutomationTemplateReference = {
  type: AUTOMATION_TEMPLATE_TYPES.BUILTIN,
  key: BUILT_IN_EMAIL_TEMPLATE_KEYS.WELCOME,
};

type AutomationRecipient = { id: UUIDType; email: string; firstName: string; lastName: string };

const readResponseData = <Schema extends TSchema>(
  schema: Schema,
  response: request.Response,
): Static<Schema> => {
  const data: unknown = response.body.data;

  if (!Value.Check(schema, data)) {
    throw new Error(`Unexpected response shape: ${JSON.stringify(response.body)}`);
  }

  return data;
};

/** A welcome workflow that sends `emailCount` emails one after another to each learner. */
export function buildWelcomeEmailSequence(
  template: AutomationTemplateReference = BUILT_IN_WELCOME_TEMPLATE,
  emailCount = 1,
): AutomationDefinition {
  const triggerId = randomUUID();
  const steps: AutomationStep[] = [
    {
      id: triggerId,
      parentId: null,
      position: 0,
      type: AUTOMATION_STEP_TYPES.TRIGGER,
      config: { eventKind: AUTOMATION_EVENT_KINDS.WELCOME },
    },
  ];

  for (let emailIndex = 0; emailIndex < emailCount; emailIndex++) {
    steps.push({
      id: randomUUID(),
      parentId: steps[steps.length - 1].id,
      position: 0,
      type: AUTOMATION_STEP_TYPES.SEND_EMAIL,
      config: {
        template,
        mappings: {
          courses_link: { type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field: "courses_link" },
        },
      },
    });
  }

  return {
    name: `Welcome sequence ${randomUUID()}`,
    description: "Welcomes new learners",
    workflow: { rootStepId: triggerId, steps },
  };
}

/** Provisions the tenant's built-in automations and disables them, so only the test's own workflows send email. */
export async function arrangeDisabledBuiltInAutomations(
  app: INestApplication,
  tenantId: UUIDType,
): Promise<void> {
  await app.get(TenantDbRunnerService).runWithTenant(tenantId, async () => {
    await app.get(DefaultAutomationSetupService).ensureTenantDefaultAutomations();
    await app
      .get<DatabasePg>(DB)
      .update(automations)
      .set({ status: AUTOMATION_STATUSES.DISABLED })
      .where(isNotNull(automations.builtInKey));
  });
}

/** Enables the tenant's provisioned built-in automation for `eventKind` through the HTTP API. */
export async function arrangeEnabledBuiltInAutomation(
  app: INestApplication,
  cookie: string,
  tenantId: UUIDType,
  eventKind: AutomationEventKind,
) {
  const [builtIn] = await app
    .get(TenantDbRunnerService)
    .runWithTenant(tenantId, () =>
      app
        .get<DatabasePg>(DB)
        .select({ id: automations.id })
        .from(automations)
        .where(eq(automations.builtInKey, eventKind)),
    );

  if (!builtIn) {
    throw new Error(`The tenant has no built-in ${eventKind} automation`);
  }

  return readResponseData(
    automationSchema,
    await request(app.getHttpServer())
      .post(`/api/automations/${builtIn.id}/enable`)
      .set("Cookie", cookie)
      .expect(201),
  );
}

export async function arrangeEnabledAutomation(
  app: INestApplication,
  cookie: string,
  definition: AutomationDefinition,
) {
  const created = readResponseData(
    automationSchema,
    await request(app.getHttpServer())
      .post("/api/automations")
      .set("Cookie", cookie)
      .send(definition)
      .expect(201),
  );

  return readResponseData(
    automationSchema,
    await request(app.getHttpServer())
      .post(`/api/automations/${created.id}/enable`)
      .set("Cookie", cookie)
      .expect(201),
  );
}

export async function fetchAutomation(app: INestApplication, cookie: string, automationId: string) {
  return readResponseData(
    automationSchema,
    await request(app.getHttpServer())
      .get(`/api/automations/${automationId}`)
      .set("Cookie", cookie)
      .expect(200),
  );
}

/** The built-in welcome email as an English-only custom template draft. */
export function buildWelcomeEmailTemplateBody(): CreateEmailTemplateBody {
  const { name, subject, content, placeholders } = getBuiltInTemplatePublication(
    BUILT_IN_EMAIL_TEMPLATE_KEYS.WELCOME,
  );
  const english = SUPPORTED_LANGUAGES.EN;

  return structuredClone({
    name: { [english]: name[english] },
    subject: { [english]: subject[english] },
    content: { [english]: content[english] },
    baseLanguage: english,
    placeholders,
  });
}

export async function arrangePublishedEmailTemplate(
  app: INestApplication,
  cookie: string,
  body: CreateEmailTemplateBody = buildWelcomeEmailTemplateBody(),
) {
  const created = readResponseData(
    emailTemplateSchema,
    await request(app.getHttpServer())
      .post("/api/email-templates")
      .set("Cookie", cookie)
      .send(body)
      .expect(201),
  );

  if (!created.id) {
    throw new Error("A created email template must have an id");
  }

  const published = readResponseData(
    emailTemplateSchema,
    await request(app.getHttpServer())
      .post(`/api/email-templates/${created.id}/publish`)
      .set("Cookie", cookie)
      .send({})
      .expect(201),
  );

  return { ...published, id: created.id };
}

/** Publishes a password-recovery notification whose reset link is prepared from `accountActionIntentId`. */
export async function publishPasswordRecoveryNotification(
  app: INestApplication,
  tenantId: UUIDType,
  learner: AutomationRecipient,
  accountActionIntentId: UUIDType,
) {
  await app.get(TenantDbRunnerService).runWithTenant(tenantId, () =>
    app.get(OutboxPublisher).publish(
      new NotificationEvent({
        occurrenceId: randomUUID(),
        kind: AUTOMATION_EVENT_KINDS.PASSWORD_RECOVERY,
        recipients: [
          {
            itemId: learner.id,
            email: learner.email,
            name: learner.firstName,
            language: SUPPORTED_LANGUAGES.EN,
            eventFields: { name: learner.firstName },
            accountActionIntentId,
          },
        ],
      }),
    ),
  );
}

/** Publishes a committed welcome notification for the learners and dispatches it, creating the runs. */
export async function publishWelcomeNotification(
  app: INestApplication,
  tenantId: UUIDType,
  learners: AutomationRecipient[],
) {
  const occurrenceId = randomUUID();

  await app.get(TenantDbRunnerService).runWithTenant(tenantId, () =>
    app.get(OutboxPublisher).publish(
      new NotificationEvent({
        occurrenceId,
        kind: AUTOMATION_EVENT_KINDS.WELCOME,
        recipients: learners.map((learner) => ({
          itemId: learner.id,
          email: learner.email,
          name: `${learner.firstName} ${learner.lastName}`,
          language: SUPPORTED_LANGUAGES.EN,
          eventFields: { courses_link: WELCOME_COURSES_LINK },
        })),
      }),
    ),
  );
  await dispatchOutbox(app);

  return app.get(TenantDbRunnerService).runWithTenant(tenantId, async () => {
    const runs = await app
      .get<DatabasePg>(DB)
      .select({ id: automationRuns.id })
      .from(automationRuns)
      .where(eq(automationRuns.occurrenceId, occurrenceId));

    return runs.map(({ id }) => id);
  });
}

/** The run's history as the run-history endpoint shows it, with deliveries in sending order. */
export async function fetchAutomationRunDetail(
  app: INestApplication,
  cookie: string,
  runId: string,
) {
  const detail = readResponseData(
    automationRunDetailSchema,
    await request(app.getHttpServer())
      .get(`/api/automation-runs/${runId}`)
      .set("Cookie", cookie)
      .expect(200),
  );

  return {
    ...detail,
    deliveries: [...detail.deliveries].sort((first, second) => first.stepOrder - second.stepOrder),
  };
}
