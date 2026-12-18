import { Injectable } from "@nestjs/common";

import { OutboxEventsHandler } from "src/outbox/outbox.decorators";

import { AutomationEmailDeliveriesRequestedEvent } from "../events/notification-event";
import { AutomationRunCreationService } from "../services/automation-run-creation.service";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

@Injectable()
@OutboxEventsHandler(AutomationEmailDeliveriesRequestedEvent)
export class AutomationEmailDeliveriesRequestedHandler
  implements OutboxEventsHandlerOf<AutomationEmailDeliveriesRequestedEvent>
{
  constructor(private readonly automationRunCreationService: AutomationRunCreationService) {}

  async handleOutboxEvent({ emailDeliveriesRequestData }: AutomationEmailDeliveriesRequestedEvent) {
    await this.automationRunCreationService.enqueueAutomationEmailDeliveries(
      emailDeliveriesRequestData.emailDeliveryIds,
    );
  }
}
