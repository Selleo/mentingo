import { Injectable } from "@nestjs/common";

import { ResourceVideoDurationUpdatedEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { dbAls } from "src/storage/db/db-als.store";

import { TranscriptRepository } from "./transcript.repository";
import { TranscriptService } from "./transcript.service";

import type { OutboxDeliveryContext, OutboxEventsHandlerOf } from "src/outbox/outbox.types";

@Injectable()
@OutboxEventsHandler(ResourceVideoDurationUpdatedEvent)
export class TranscriptHandler implements OutboxEventsHandlerOf<ResourceVideoDurationUpdatedEvent> {
  constructor(
    private readonly transcriptService: TranscriptService,
    private readonly transcriptRepository: TranscriptRepository,
  ) {}
  async handleOutboxEvent(
    event: ResourceVideoDurationUpdatedEvent,
    { eventId }: OutboxDeliveryContext,
  ) {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) return;
    const { resourceId } = event.resourceVideoDurationUpdatedData;
    if (await this.transcriptRepository.isVideo(resourceId))
      await this.transcriptService.generate(resourceId, undefined, eventId);
  }
}
