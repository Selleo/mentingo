import { Injectable } from "@nestjs/common";

import { CourseVersionSwitchRequestedEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { dbAls } from "src/storage/db/db-als.store";

import { CourseVersionForcedSwitchService } from "../course-version-forced-switch.service";

import type { OutboxDeliveryContext, OutboxEventsHandlerOf } from "src/outbox/outbox.types";

/** Hands an administrator's forced version switch to the course version switch queue. */
@Injectable()
@OutboxEventsHandler(CourseVersionSwitchRequestedEvent)
export class CourseVersionSwitchRequestedHandler
  implements OutboxEventsHandlerOf<CourseVersionSwitchRequestedEvent>
{
  constructor(
    private readonly courseVersionForcedSwitchService: CourseVersionForcedSwitchService,
  ) {}

  async handleOutboxEvent(
    event: CourseVersionSwitchRequestedEvent,
    { eventId }: OutboxDeliveryContext,
  ) {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) throw new Error("A course version switch requires a tenant context");

    await this.courseVersionForcedSwitchService.queueForcedSwitch(
      event.courseVersionSwitchRequestedData,
      { tenantId, eventId },
    );
  }
}
