import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import {
  AUTOMATION_MAPPING_TYPES,
  AUTOMATION_RECIPIENT_TYPES,
  AUTOMATION_STEP_TYPES,
  AUTOMATION_TEMPLATE_TYPES,
  AUTOMATION_GROUP_CONDITION_FIELDS,
  AUTOMATION_FIELD_SENSITIVITIES,
  AUTOMATION_PLACEHOLDER_TYPES,
  hasPermission,
  PERMISSIONS,
  type SupportedLanguages,
  type AutomationStep,
  type AutomationDefinition,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { acquireAutomationLifecycleLock } from "src/automation-execution/utils/acquire-automation-lifecycle-lock";
import { AUTOMATION_LIFECYCLE_OPERATIONS } from "src/automations/automation.constants";
import { AUTOMATION_EVENT_CATALOG } from "src/automations/catalog/automation-event-catalog";
import {
  automationDefinitionSchema,
  automationWorkflowSchema,
  type AutomationSimulationResponse,
} from "src/automations/schema/automation.schema";
import { AutomationManagementService } from "src/automations/services/automation-management.service";
import { AutomationValidationAndSimulationService } from "src/automations/services/automation-validation-and-simulation.service";
import { isRecord } from "src/common/utils/object.utils";
import {
  createEmailTemplateSchema,
  type CreateEmailTemplateBody,
} from "src/email-templates/schemas/email-template.schema";
import { EmailTemplateManagementService } from "src/email-templates/services/email-template-management.service";
import { LocalizationService } from "src/localization/localization.service";
import { courseAuthoringExportHash } from "src/luma/course-authoring-export-hash";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { automations, automationSteps } from "src/storage/schema";

import type { CreatorItem } from "./live-creators.schema";
import type { DatabasePg } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

type SharedTemplateImpact = {
  templateId: string;
  name: string;
  automations: { id: string; name: string }[];
};

class SimulationRollback extends Error {
  constructor(
    readonly simulation: AutomationSimulationResponse,
    readonly sharedTemplates: SharedTemplateImpact[],
  ) {
    super();
  }
}

function templateReference(step: AutomationStep) {
  if (
    step.type === AUTOMATION_STEP_TYPES.SEND_EMAIL &&
    step.config.template?.type === AUTOMATION_TEMPLATE_TYPES.CUSTOM
  )
    return step.config.template.id;
}

@Injectable()
export class AutomationCreatorService {
  constructor(
    private readonly localization: LocalizationService,
    private readonly management: AutomationManagementService,
    private readonly validation: AutomationValidationAndSimulationService,
    private readonly templates: EmailTemplateManagementService,
    private readonly transactions: TenantDbRunnerService,
  ) {}

  private async recipientOptions(
    type: typeof AUTOMATION_RECIPIENT_TYPES.GROUP | typeof AUTOMATION_RECIPIENT_TYPES.ROLE,
    language: SupportedLanguages,
    tenantId: string,
  ) {
    const page = (number: number) =>
      this.management.listAutomationRecipientOptions(
        { type, language, page: number, perPage: 100 },
        tenantId,
      );
    const first = await page(1);
    const result = [...first.data];
    for (let number = 2; result.length < first.pagination.totalItems; number++) {
      const next = await page(number);
      if (!next.data.length) break;
      result.push(...next.data);
    }
    return result;
  }

  async context(actor: CurrentUserType, language: SupportedLanguages, targetId?: string) {
    const [templates, groups, roles, record] = await Promise.all([
      this.validation.listPublishedEmailTemplateOptions(language),
      this.recipientOptions(AUTOMATION_RECIPIENT_TYPES.GROUP, language, actor.tenantId),
      this.recipientOptions(AUTOMATION_RECIPIENT_TYPES.ROLE, language, actor.tenantId),
      targetId ? this.management.getAutomation(targetId, language) : undefined,
    ]);
    const items: CreatorItem[] = [];
    const originals: Record<string, string> = {};
    if (record) {
      items.push({
        id: record.id,
        kind: "automation",
        value: {
          name: record.name,
          description: record.description,
          rootStepId: record.workflow.rootStepId,
        },
      });
      for (const step of record.workflow.steps)
        items.push({ id: step.id, kind: "step", value: { ...step } });
      originals[record.id] = record.updatedAt;
      if (hasPermission(actor.permissions, PERMISSIONS.EMAIL_TEMPLATE_MANAGE)) {
        const ids = new Set(
          record.workflow.steps.map(templateReference).filter((id): id is string => !!id),
        );
        for (const id of ids) {
          const template = await this.templates.getEmailTemplate(id);
          originals[id] = template.updatedAt ?? "";
          items.push({
            id,
            kind: "emailTemplate",
            value: {
              name: template.name,
              subject: template.subject,
              content: template.content,
              baseLanguage: template.baseLanguage,
              placeholders: template.placeholders ?? [],
            },
          });
        }
      }
    }
    return {
      context: {
        valueSchemas: {
          automation: Type.Object({
            name: automationDefinitionSchema.properties.name,
            description: automationDefinitionSchema.properties.description,
            rootStepId: automationWorkflowSchema.properties.rootStepId,
          }),
          step: automationWorkflowSchema.properties.steps.items,
          emailTemplate: Type.Object({
            ...createEmailTemplateSchema.properties,
            editShared: Type.Optional(Type.Boolean()),
          }),
        },
        events: AUTOMATION_EVENT_CATALOG.map((event) => {
          const groupField = AUTOMATION_GROUP_CONDITION_FIELDS[event.kind];
          const booleanFields = event.fields.filter(
            (field) =>
              field.type === AUTOMATION_PLACEHOLDER_TYPES.BOOLEAN &&
              field.sensitivity !== AUTOMATION_FIELD_SENSITIVITIES.ACCOUNT_ACTION_LINK,
          );
          return {
            ...event,
            fields: event.fields.map(({ sampleValue: _sample, ...field }) => field),
            providedVariables: event.providedVariables.map(
              ({ sampleValue: _sample, ...variable }) => variable,
            ),
            allowedConditionFields: [
              ...booleanFields.map((field) => ({ key: field.key, type: "boolean" })),
              ...(groupField
                ? [
                    {
                      key: groupField,
                      type: "group",
                      equalsOptions: groups.map(({ id, label }) => ({ id, label })),
                    },
                  ]
                : []),
            ],
          };
        }),
        templates,
        groups,
        roles,
        originals,
      },
      items,
    };
  }

  private async prepare(
    actor: CurrentUserType,
    items: CreatorItem[],
    originalItems: CreatorItem[],
    baseline: Record<string, unknown>,
    language: SupportedLanguages,
    targetId?: string,
  ) {
    const current = targetId ? await this.management.getAutomation(targetId, language) : undefined;
    if (current && current.updatedAt !== baseline[current.id])
      throw new ConflictException("creator.workflowChanged");
    const headers = items.filter(
      (item) => item.kind === "automation" && item.operation !== "delete",
    );
    const header = headers[0];
    if (headers.length !== 1 || !header || (targetId && targetId !== header.id))
      throw new BadRequestException("creator.oneWorkflowRequired");
    const root = items.find((item) => item.kind === "step" && item.id === header.value.rootStepId);
    const eventKind = isRecord(root?.value.config) ? root.value.config.eventKind : undefined;
    const event = AUTOMATION_EVENT_CATALOG.find((entry) => entry.kind === eventKind);
    const steps = items
      .filter((item) => item.kind === "step" && item.operation !== "delete")
      .map((item) => {
        const value = structuredClone(item.value);
        // The native writer binds steps to the saved workflow, including newly allocated IDs.
        delete value.automationId;
        const mappings = isRecord(value.config) ? value.config.mappings : undefined;
        if (value.type === AUTOMATION_STEP_TYPES.SEND_EMAIL && isRecord(mappings)) {
          for (const [key, mapping] of Object.entries(mappings)) {
            if (mapping === key && event?.fields.some((field) => field.key === key)) {
              mappings[key] = {
                type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD,
                field: key,
              };
            }
          }
        }
        return { ...value, id: item.id };
      });
    const candidate = {
      name: header.value.name,
      description: header.value.description ?? "",
      workflow: { rootStepId: header.value.rootStepId, steps },
    };
    if (!Value.Check(automationDefinitionSchema, candidate))
      throw new BadRequestException("creator.invalidWorkflow");
    // The native DTO models recursively nested JSON placeholder values.
    const definition = candidate as AutomationDefinition;
    const mapping = new Map<string, string>();
    for (const item of items.filter(
      (item) => item.kind === "emailTemplate" && item.operation !== "delete",
    )) {
      const original = originalItems.find(
        (existing) => existing.kind === "emailTemplate" && existing.id === item.id,
      );
      if (
        original &&
        courseAuthoringExportHash(original.value) === courseAuthoringExportHash(item.value)
      )
        continue;
      if (!hasPermission(actor.permissions, PERMISSIONS.EMAIL_TEMPLATE_MANAGE))
        throw new ForbiddenException("auth.error.missingPermission");
      if (!definition.workflow.steps.some((step) => templateReference(step) === item.id))
        throw new BadRequestException("creator.unusedTemplate");
      const { editShared, ...input } = item.value;
      if (Array.isArray(input.placeholders)) {
        input.placeholders = input.placeholders.map((placeholder: unknown) =>
          isRecord(placeholder) ? { required: true, ...placeholder } : placeholder,
        );
      }
      if (!Value.Check(createEmailTemplateSchema, input))
        throw new BadRequestException("creator.invalidTemplate");
      const templateInput = input as CreateEmailTemplateBody;
      if (
        original &&
        (await this.templates.getEmailTemplate(item.id)).updatedAt !== baseline[item.id]
      )
        throw new ConflictException("creator.templateChanged");
      let persistedId: string | null;
      if (original && editShared === true) {
        const { name, subject, content, placeholders } = templateInput;
        await this.templates.updateEmailTemplate(
          item.id,
          { name, subject, content, placeholders },
          actor,
        );
        persistedId = item.id;
      } else {
        const created = await this.templates.createEmailTemplate(
          templateInput,
          actor.tenantId,
          actor,
        );
        persistedId = created.id;
      }
      if (!persistedId) throw new ConflictException("creator.templateUnavailable");
      await this.templates.publishEmailTemplate(persistedId, actor, { language });
      mapping.set(item.id, persistedId);
    }
    for (const step of definition.workflow.steps) {
      if (
        step.type === AUTOMATION_STEP_TYPES.SEND_EMAIL &&
        step.config.template?.type === AUTOMATION_TEMPLATE_TYPES.CUSTOM
      ) {
        step.config.template = {
          ...step.config.template,
          id: mapping.get(step.config.template.id) ?? step.config.template.id,
        };
      }
    }
    return definition;
  }

  private async sharedImpact(
    transaction: DatabasePg,
    items: CreatorItem[],
    originals: CreatorItem[],
    language: SupportedLanguages,
  ) {
    const edits = items.filter(
      (item) =>
        item.kind === "emailTemplate" &&
        item.operation !== "delete" &&
        item.value.editShared === true &&
        originals.some((original) => original.id === item.id),
    );
    if (!edits.length) return [];
    const reference = sql<string>`${automationSteps.configuration}->'template'->>'id'`;
    const rows = await transaction
      .selectDistinct({
        templateId: reference,
        id: automations.id,
        name: this.localization.getLocalizedSqlField(automations.name, language, automations),
      })
      .from(automationSteps)
      .innerJoin(automations, eq(automations.id, automationSteps.automationId))
      .where(
        and(
          isNull(automations.deletedAt),
          inArray(
            reference,
            edits.map((item) => item.id),
          ),
          sql`${automationSteps.configuration}->'template'->>'type' = ${AUTOMATION_TEMPLATE_TYPES.CUSTOM}`,
        ),
      )
      .orderBy(automations.id);
    return edits.map((item) => ({
      templateId: item.id,
      name: String(item.value.name),
      automations: rows
        .filter((row) => row.templateId === item.id)
        .map(({ id, name }) => ({ id, name })),
    }));
  }

  async preview(
    actor: CurrentUserType,
    items: CreatorItem[],
    originals: CreatorItem[],
    baseline: Record<string, unknown>,
    language: SupportedLanguages,
    targetId?: string,
  ) {
    // All template writes required to exercise the native renderer are rolled back with the preview.
    try {
      await this.transactions.transactionWithHandle(async (transaction) => {
        await acquireAutomationLifecycleLock(transaction);
        const sharedTemplates = await this.sharedImpact(transaction, items, originals, language);
        const definition = await this.prepare(
          actor,
          items,
          originals,
          baseline,
          language,
          targetId,
        );
        const result = await this.validation.simulateAutomation(
          { workflow: definition.workflow, automationId: targetId, language },
          actor,
        );
        throw new SimulationRollback(result, sharedTemplates);
      });
    } catch (error) {
      if (!(error instanceof SimulationRollback)) throw error;
      const changes = items.flatMap((item) => {
        const before = originals.find((original) => original.id === item.id)?.value ?? null;
        const after = item.operation === "delete" ? null : item.value;
        return courseAuthoringExportHash({ value: before }) ===
          courseAuthoringExportHash({ value: after })
          ? []
          : [{ operationId: item.id, before, after }];
      });
      return {
        previewToken: courseAuthoringExportHash({
          items,
          baseline,
          sharedTemplates: error.sharedTemplates,
        }),
        impact: { simulation: error.simulation, sharedTemplates: error.sharedTemplates, changes },
        issues: error.simulation.issues.map((issue) => issue.code),
        deletions: [],
        verifierIds: [],
      };
    }
    throw new ConflictException("creator.previewIncomplete");
  }

  async apply(
    actor: CurrentUserType,
    items: CreatorItem[],
    originals: CreatorItem[],
    baseline: Record<string, unknown>,
    language: SupportedLanguages,
    previewToken: string,
    confirmedSharedTemplateIds: string[],
    targetId?: string,
  ) {
    return this.transactions.transactionWithHandle(async (transaction) => {
      await acquireAutomationLifecycleLock(transaction);
      const sharedTemplates = await this.sharedImpact(transaction, items, originals, language);
      if (previewToken !== courseAuthoringExportHash({ items, baseline, sharedTemplates }))
        throw new ConflictException("creator.previewChanged");
      if (
        sharedTemplates.some(
          (template) => !confirmedSharedTemplateIds.includes(template.templateId),
        )
      )
        throw new BadRequestException("creator.sharedTemplateApprovalRequired");
      const definition = await this.prepare(actor, items, originals, baseline, language, targetId);
      await this.validation.assertAutomationReady(definition.workflow, targetId, actor.tenantId);
      if (!targetId)
        return (await this.management.createAutomation(definition, actor, language)).id;
      return (
        await this.management.changeAutomationLifecycle(
          targetId,
          AUTOMATION_LIFECYCLE_OPERATIONS.APPLY,
          actor,
          language,
          definition,
        )
      ).id;
    });
  }
}
