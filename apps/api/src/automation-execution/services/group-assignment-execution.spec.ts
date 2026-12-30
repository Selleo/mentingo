import { createUserNotificationEvent } from "../utils/create-user-notification-event";

import { AutomationRecipientResolverService } from "./automation-recipient-resolver.service";
import { AutomationRunCreationService } from "./automation-run-creation.service";

import type { AutomationRecipientRepository } from "../repositories/automation-recipient.repository";
import type { AutomationRecord } from "src/automations/automation.types";
import type { DatabasePg } from "src/common";

it("queues a personalized welcome only when the group condition matches the assigned group", async () => {
  const groupId = "00000000-0000-4000-8000-000000000002";
  const automation = (id: string, selectedGroupId: string) =>
    ({
      id,
      appliedDefinition: {
        name: id,
        workflow: {
          rootStepId: "00000000-0000-4000-8000-000000000010",
          steps: [
            {
              id: "00000000-0000-4000-8000-000000000010",
              parentId: null,
              position: 0,
              type: "trigger",
              config: { eventKind: "user_assigned_to_group" },
            },
            {
              id: "00000000-0000-4000-8000-000000000012",
              parentId: "00000000-0000-4000-8000-000000000010",
              position: 0,
              type: "condition",
              config: { field: "group_id", equals: selectedGroupId },
            },
            {
              id: "00000000-0000-4000-8000-000000000011",
              parentId: "00000000-0000-4000-8000-000000000012",
              position: 0,
              type: "send_email",
              config: { template: { type: "builtin", key: "welcome" }, mappings: {} },
            },
          ],
        },
      },
      executionVersion: 1,
    }) as AutomationRecord;
  const insertRun = jest.fn(async () => ({ id: "run" }));
  const insertDeliveries = jest.fn();
  const publishMany = jest.fn();
  const listRecipients = jest.fn();
  const resolver = new AutomationRecipientResolverService({
    listAutomationRecipients: listRecipients,
  } as unknown as AutomationRecipientRepository);
  const service = new AutomationRunCreationService(
    ...([
      {
        listEnabledAutomations: async () => [
          automation("matching", groupId),
          automation("other", "other-group"),
        ],
      },
      {
        insertNotificationOccurrenceIfNew: async () => ({}),
        insertAutomationRun: insertRun,
        insertAutomationEmailDeliveries: insertDeliveries,
      },
      {},
      {},
      { publishMany },
      {},
      { ensureTenantDefaultAutomations: async () => undefined },
      resolver,
    ] as unknown as ConstructorParameters<typeof AutomationRunCreationService>),
  );
  const event = createUserNotificationEvent({
    kind: "user_assigned_to_group",
    user: { id: "learner", firstName: "Alex", lastName: "Morgan", email: "alex@example.com" },
    language: "pl",
    eventFields: { group_id: groupId, group_name: "Nowi pracownicy" },
  });
  await service.createAutomationRunsForNotificationEvent(event.notificationData, {
    execute: async () => [],
  } as unknown as DatabasePg);
  expect(insertRun).toHaveBeenCalledWith(
    expect.objectContaining({ automationId: "matching" }),
    expect.anything(),
  );
  const storedDeliveries = insertDeliveries.mock.calls.flatMap(([deliveries]) => deliveries);

  expect(storedDeliveries).toEqual([
    expect.objectContaining({
      recipientEmail: "alex@example.com",
      recipientItemId: "learner",
      language: "pl",
      eventFields: expect.objectContaining({
        group_id: groupId,
        group_name: "Nowi pracownicy",
        userFirstName: "Alex",
        userLastName: "Morgan",
        userEmail: "alex@example.com",
      }),
    }),
  ]);
  expect(listRecipients).not.toHaveBeenCalled();
  expect(publishMany).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        emailDeliveriesRequestData: { emailDeliveryIds: [storedDeliveries[0].id] },
      }),
    ],
    expect.anything(),
  );
});
