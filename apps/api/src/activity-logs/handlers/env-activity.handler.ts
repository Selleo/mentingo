import { Injectable } from "@nestjs/common";

import { UpdateEnvEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";

import { ActivityLogsService } from "../activity-logs.service";
import { ACTIVITY_LOG_ACTION_TYPES, ACTIVITY_LOG_RESOURCE_TYPES } from "../types";
import { buildActivityLogMetadata } from "../utils/build-activity-log-metadata";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type EnvEventType = UpdateEnvEvent;

@Injectable()
@OutboxEventsHandler(UpdateEnvEvent)
export class EnvActivityHandler implements OutboxEventsHandlerOf<EnvEventType> {
  constructor(private readonly activityLogsService: ActivityLogsService) {}

  async handleOutboxEvent(event: EnvEventType) {
    if (event instanceof UpdateEnvEvent) return await this.handleUpdate(event);
  }

  private async handleUpdate(event: UpdateEnvEvent) {
    const { actor, updatedEnvKeys, previousValues, updatedValues, context } = event.updateEnvData;

    if (!previousValues || !updatedValues) {
      return await this.activityLogsService.recordActivity({
        actor,
        operation: ACTIVITY_LOG_ACTION_TYPES.UPDATE,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.INTEGRATION,
        resourceId: null,
        changedFields: updatedEnvKeys ?? [],
      });
    }

    const metadata = buildActivityLogMetadata({
      previous: previousValues,
      updated: updatedValues,
      context: context ?? null,
    });

    await this.activityLogsService.recordActivity({
      actor,
      operation: ACTIVITY_LOG_ACTION_TYPES.UPDATE,
      resourceType: ACTIVITY_LOG_RESOURCE_TYPES.INTEGRATION,
      resourceId: null,
      changedFields: metadata.changedFields,
      before: metadata.before,
      after: metadata.after,
      context: metadata.context ?? null,
    });
  }
}
