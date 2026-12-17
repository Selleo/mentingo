import { createHash } from "node:crypto";

import { Injectable } from "@nestjs/common";
import {
  AUTOMATION_FIELD_SENSITIVITIES,
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_RECIPIENT_AUDIENCES,
  AUTOMATION_RECIPIENT_TYPES,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  type AutomationRecipientAudience,
  type AutomationSendEmailStep,
} from "@repo/shared";

import { findAutomationEventDefinition } from "src/automations/catalog/automation-event-catalog";
import { getAccountActionPlaceholderNames } from "src/automations/mappers/automation-mapping";

import { AutomationRecipientRepository } from "../repositories/automation-recipient.repository";

import type { NotificationEventItem, NotificationRecipient } from "../automation-execution.types";
import type { NotificationEventData } from "../events/notification-event";
import type { DatabasePg } from "src/common";

@Injectable()
export class AutomationRecipientResolverService {
  constructor(private readonly automationRecipientRepository: AutomationRecipientRepository) {}

  async resolveAutomationRecipients(
    step: AutomationSendEmailStep,
    event: NotificationEventData,
    transaction: DatabasePg,
  ): Promise<NotificationRecipient[]> {
    const selection = step.config.recipients ?? { type: AUTOMATION_RECIPIENT_TYPES.EVENT };

    if (selection.type === AUTOMATION_RECIPIENT_TYPES.EVENT) {
      return this.selectEventRecipientsForAudience(event, selection.audience);
    }

    const eventDefinition = findAutomationEventDefinition(event.kind);

    if (
      eventDefinition &&
      getAccountActionPlaceholderNames(eventDefinition, step.config.mappings ?? {}).length > 0
    ) {
      return [];
    }

    const users = await this.automationRecipientRepository.listAutomationRecipients(
      selection,
      transaction,
    );

    const items = event.items
      ? [...new Map(event.items.map((item) => [item.itemId, item])).values()]
      : this.deduplicateNotificationItemsFromRecipients(event);

    const sensitiveFields = new Set(
      eventDefinition?.fields
        .filter((field) => field.sensitivity === AUTOMATION_FIELD_SENSITIVITIES.ACCOUNT_ACTION_LINK)
        .map((field) => field.key),
    );

    const snapshotIds = this.indexOriginalRecipientOccurrences(event);

    const itemRepetitions = new Map<string, number>();

    const usesRecipientIdentityFields = this.usesRecipientIdentityFields(event);

    return items.flatMap((item) => {
      const fieldId = this.hashNotificationItemFields(item.eventFields, event);
      const index = itemRepetitions.get(fieldId) ?? 0;

      itemRepetitions.set(fieldId, index + 1);

      return users.map((user) => ({
        itemId:
          snapshotIds.get(`${fieldId}:${user.email}:${index}`) ??
          `selected:${fieldId}:${user.email}:${index}`,
        email: user.email,
        name: `${user.firstName} ${user.lastName}`,
        language:
          user.language && isSupportedLanguage(user.language)
            ? user.language
            : SUPPORTED_LANGUAGES.EN,
        // These fields describe the source event, including its learner, rather than its destination.
        eventFields: {
          ...Object.fromEntries(
            Object.entries(item.eventFields).filter(([key]) => !sensitiveFields.has(key)),
          ),
          ...(usesRecipientIdentityFields
            ? {
                userEmail: user.email,
                userFirstName: user.firstName,
                userLastName: user.lastName,
              }
            : {}),
        },
      }));
    });
  }

  /** Course completion carries learner and administrator recipients; each email action picks one audience. */
  private selectEventRecipientsForAudience(
    event: NotificationEventData,
    audience: AutomationRecipientAudience = AUTOMATION_RECIPIENT_AUDIENCES.LEARNER,
  ): NotificationRecipient[] {
    if (event.kind !== AUTOMATION_EVENT_KINDS.USER_FINISHED_COURSE) {
      return event.recipients;
    }

    return event.recipients.filter(
      (recipient) => (recipient.audience ?? AUTOMATION_RECIPIENT_AUDIENCES.LEARNER) === audience,
    );
  }

  private indexOriginalRecipientOccurrences(event: NotificationEventData): Map<string, string> {
    const snapshotIds = new Map<string, string>();
    const snapshotRepetitions = new Map<string, number>();

    for (const recipient of event.recipients) {
      const key = `${this.hashNotificationItemFields(recipient.eventFields, event)}:${
        recipient.email
      }`;

      const index = snapshotRepetitions.get(key) ?? 0;

      snapshotRepetitions.set(key, index + 1);
      snapshotIds.set(`${key}:${index}`, recipient.itemId);
    }

    return snapshotIds;
  }

  private deduplicateNotificationItemsFromRecipients(
    event: NotificationEventData,
  ): NotificationEventItem[] {
    const items = new Map<string, NotificationEventItem>();
    const repetitions = new Map<string, number>();

    for (const recipient of event.recipients) {
      const fieldId = this.hashNotificationItemFields(recipient.eventFields, event);
      const sourceKey = `${fieldId}:${recipient.email}`;
      const index = repetitions.get(sourceKey) ?? 0;
      const itemId = `${fieldId}:${index}`;

      repetitions.set(sourceKey, index + 1);
      items.set(itemId, { itemId, eventFields: recipient.eventFields });
    }

    return [...items.values()];
  }

  private usesRecipientIdentityFields(event: NotificationEventData): boolean {
    return (
      [
        AUTOMATION_EVENT_KINDS.ADMIN_OVERDUE_COURSES,
        AUTOMATION_EVENT_KINDS.ADMIN_COURSE_DUE_DATES_AT_RISK,
        AUTOMATION_EVENT_KINDS.ANNOUNCEMENT,
        AUTOMATION_EVENT_KINDS.LIVE_TRAINING_STARTED,
        AUTOMATION_EVENT_KINDS.LIVE_TRAINING_REMINDER,
        AUTOMATION_EVENT_KINDS.LIVE_TRAINING_ENDED,
        AUTOMATION_EVENT_KINDS.QUIZ_GRADING_DIGEST,
        AUTOMATION_EVENT_KINDS.DISCUSSION_REPLY,
        AUTOMATION_EVENT_KINDS.TENANT_USER_CAPACITY,
        AUTOMATION_EVENT_KINDS.CONTENT_MARKETPLACE_COURSE_UPDATE,
        AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE,
      ] as string[]
    ).includes(event.kind);
  }

  private hashNotificationItemFields(
    fields: NotificationEventItem["eventFields"],
    event: NotificationEventData,
  ): string {
    const audienceFields = this.usesRecipientIdentityFields(event)
      ? new Set(["userEmail", "userFirstName", "userLastName"])
      : new Set<string>();

    return createHash("sha256")
      .update(
        JSON.stringify(
          Object.fromEntries(
            Object.entries(fields)
              .filter(([key]) => !audienceFields.has(key))
              .sort(([left], [right]) => left.localeCompare(right)),
          ),
        ),
      )
      .digest("hex");
  }
}
