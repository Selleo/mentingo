import { Injectable, Logger } from "@nestjs/common";

import { OutboxRepository } from "src/outbox/outbox.repository";

import { DeadOutboxEventsRepository } from "./dead-outbox-events.repository";

import type {
  DeadOutboxEventsResponse,
  ReplayedOutboxEventsResponse,
} from "./dead-outbox-events.schema";
import type { PaginatedResponse, UUIDType } from "src/common";

@Injectable()
export class DeadOutboxEventsService {
  private readonly logger = new Logger(DeadOutboxEventsService.name);

  constructor(
    private readonly deadOutboxEventsRepository: DeadOutboxEventsRepository,
    private readonly outboxRepository: OutboxRepository,
  ) {}

  async listDeadEvents(
    page = 1,
    perPage = 20,
  ): Promise<PaginatedResponse<DeadOutboxEventsResponse>> {
    const [data, totalItems] = await Promise.all([
      this.deadOutboxEventsRepository.findDeadEvents(page, perPage),
      this.deadOutboxEventsRepository.countDeadEvents(),
    ]);

    return { data, pagination: { totalItems, page, perPage } };
  }

  /** Gives dead events a fresh set of attempts. Events that are no longer dead are skipped. */
  async replayDeadEvents(
    eventIds: UUIDType[],
    actorId: UUIDType,
  ): Promise<ReplayedOutboxEventsResponse> {
    const replayedEventIds =
      await this.deadOutboxEventsRepository.returnDeadEventsToPending(eventIds);

    if (replayedEventIds.length) {
      await this.outboxRepository.notifyPending();
      this.logger.log(`User ${actorId} replayed outbox events: ${replayedEventIds.join(", ")}`);
    }

    return { replayedEventIds };
  }
}
