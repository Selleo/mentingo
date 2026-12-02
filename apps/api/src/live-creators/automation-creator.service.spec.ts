import { randomUUID } from "node:crypto";

import { Test } from "@nestjs/testing";
import { getAutomationWorkflowIssues, PERMISSIONS, SUPPORTED_LANGUAGES } from "@repo/shared";
import { FormatRegistry } from "@sinclair/typebox";
import { validate } from "uuid";

import { AutomationManagementService } from "src/automations/services/automation-management.service";
import { AutomationValidationAndSimulationService } from "src/automations/services/automation-validation-and-simulation.service";
import { EmailTemplateManagementService } from "src/email-templates/services/email-template-management.service";
import { LocalizationService } from "src/localization/localization.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { AutomationCreatorService } from "./automation-creator.service";
import { selectedItems } from "./live-creators.service";

import type { CreatorItem } from "./live-creators.schema";
import type { CurrentUserType } from "src/common/types/current-user.type";

const actor: CurrentUserType = {
  userId: randomUUID(),
  tenantId: randomUUID(),
  email: "author@example.test",
  roleSlugs: [],
  permissions: [PERMISSIONS.AUTOMATION_MANAGE, PERMISSIONS.EMAIL_TEMPLATE_MANAGE],
};
const language = SUPPORTED_LANGUAGES.EN;
const rootId = randomUUID();
const templateId = randomUUID();
function proposals(): CreatorItem[] {
  return [
    {
      id: randomUUID(),
      kind: "automation",
      value: { name: "Welcome workflow", description: "", rootStepId: rootId },
    },
    {
      id: rootId,
      kind: "step",
      value: {
        parentId: null,
        position: 0,
        type: "trigger",
        config: { eventKind: "password_recovery" },
      },
    },
    {
      id: randomUUID(),
      kind: "step",
      dependencies: [templateId],
      value: {
        parentId: rootId,
        position: 0,
        type: "send_email",
        config: {
          template: { type: "custom", id: templateId },
          mappings: { reset_link: "reset_link" },
        },
      },
    },
    {
      id: templateId,
      kind: "emailTemplate",
      value: {
        name: { en: "Welcome" },
        subject: { en: "Welcome" },
        baseLanguage: "en",
        placeholders: [{ name: "reset_link", type: "url" }],
        content: { en: { type: "doc", version: 1, content: [] } },
      },
    },
  ];
}
describe("automation creator review", () => {
  beforeAll(() => FormatRegistry.Set("uuid", validate));
  it("advertises only the conditions accepted for each actual trigger, without person directory samples", async () => {
    const module = await Test.createTestingModule({
      providers: [
        AutomationCreatorService,
        { provide: LocalizationService, useValue: {} },
        { provide: EmailTemplateManagementService, useValue: {} },
        { provide: TenantDbRunnerService, useValue: {} },
        {
          provide: AutomationValidationAndSimulationService,
          useValue: { listPublishedEmailTemplateOptions: jest.fn().mockResolvedValue([]) },
        },
        {
          provide: AutomationManagementService,
          useValue: {
            listAutomationRecipientOptions: jest.fn().mockImplementation(({ type }) => ({
              data: type === "group" ? [{ id: "selected-group", label: "Operations" }] : [],
              pagination: { totalItems: type === "group" ? 1 : 0 },
            })),
          },
        },
      ],
    }).compile();
    const { context } = await module.get(AutomationCreatorService).context(actor, language);
    const completion = context.events.find((event) => event.kind === "user_finished_course");
    const assignment = context.events.find((event) => event.kind === "user_assigned_to_group");
    expect(completion?.allowedConditionFields).toContainEqual({
      key: "has_certificate",
      type: "boolean",
    });
    expect(completion?.allowedConditionFields).not.toContainEqual(
      expect.objectContaining({ key: "group_id" }),
    );
    expect(assignment?.allowedConditionFields).toContainEqual({
      key: "group_id",
      type: "group",
      equalsOptions: [{ id: "selected-group", label: "Operations" }],
    });
    expect(context).not.toHaveProperty("users");
    expect(completion?.providedVariables.every((variable) => !("sampleValue" in variable))).toBe(
      true,
    );
  });
  it("uses temporary native template IDs for simulation and preserves the approved snapshot for apply", async () => {
    const savedAutomationId = randomUUID();
    const createAutomation = jest.fn(
      (definition: Parameters<AutomationManagementService["createAutomation"]>[0]) => {
        expect(
          getAutomationWorkflowIssues(definition.workflow, { automationId: savedAutomationId }),
        ).toEqual([]);
        return { id: savedAutomationId };
      },
    );
    const simulateAutomation = jest.fn().mockResolvedValue({ issues: [] });
    const createEmailTemplate = jest.fn().mockImplementation(() => ({ id: randomUUID() }));
    const module = await Test.createTestingModule({
      providers: [
        AutomationCreatorService,
        { provide: LocalizationService, useValue: {} },
        { provide: AutomationManagementService, useValue: { createAutomation } },
        {
          provide: AutomationValidationAndSimulationService,
          useValue: { simulateAutomation, assertAutomationReady: jest.fn() },
        },
        {
          provide: EmailTemplateManagementService,
          useValue: { createEmailTemplate, publishEmailTemplate: jest.fn() },
        },
        {
          provide: TenantDbRunnerService,
          useValue: {
            transactionWithHandle: (callback: (tx: unknown) => unknown) =>
              callback({ execute: jest.fn() }),
          },
        },
      ],
    }).compile();
    const service = module.get(AutomationCreatorService);
    const items = proposals();
    for (const item of items) {
      if (item.kind === "step") item.value.automationId = items[0].id;
    }
    const before = structuredClone(items);
    const preview = await service.preview(actor, items, [], {}, language);
    expect(
      simulateAutomation.mock.calls[0][0].workflow.steps[1].config.mappings.reset_link,
    ).toEqual({ type: "event_field", field: "reset_link" });
    expect(items).toEqual(before);
    expect(preview.impact.changes).toHaveLength(4);
    expect(createAutomation).not.toHaveBeenCalled();
    await service.apply(actor, items, [], {}, language, preview.previewToken, []);
    const previewTemplate =
      simulateAutomation.mock.calls[0][0].workflow.steps[1].config.template.id;
    const action = createAutomation.mock.calls[0][0].workflow.steps[1];
    if (action.type !== "send_email" || action.config.template?.type !== "custom")
      throw new Error("Expected an email action linked to a custom template");
    const committedTemplate = action.config.template.id;
    expect(previewTemplate).not.toBe(templateId);
    expect(committedTemplate).not.toBe(previewTemplate);
    expect(items).toEqual(before);
    await module.close();
  });
  it("requires a closed selection and restores existing skipped fields", () => {
    const items = proposals();
    const [header, , action, template] = items;
    expect(() =>
      selectedItems(items, { expectedRevision: 1, operationIds: [action.id] }, [], "automations"),
    ).toThrow("creator.missingDependency");
    expect(() => selectedItems(items, { expectedRevision: 1 }, [], "competencies")).toThrow(
      "creator.invalidItems",
    );
    const oldHeader = { ...header, value: { ...header.value, name: "Previous name" } };
    const selected = selectedItems(
      items,
      { expectedRevision: 1, operationIds: [action.id, template.id] },
      [oldHeader],
      "automations",
    );
    expect(selected).toContainEqual(oldHeader);
    expect(selected).not.toContainEqual(header);
  });
});
