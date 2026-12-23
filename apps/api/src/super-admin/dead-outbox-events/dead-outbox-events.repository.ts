import { Inject, Injectable } from "@nestjs/common";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { OUTBOX_STATUSES } from "src/outbox/outbox.types";
import { DB_ADMIN } from "src/storage/db/db.providers";
import { outboxEvents, tenants } from "src/storage/schema";

import type { DeadOutboxEventsResponse } from "./dead-outbox-events.schema";
import type { UUIDType } from "src/common";

/** Reads across tenants, so it uses the admin connection. */
@Injectable()
export class DeadOutboxEventsRepository {
  constructor(@Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg) {}

  async findDeadEvents(page: number, perPage: number): Promise<DeadOutboxEventsResponse> {
    return this.dbAdmin
      .select({
        id: outboxEvents.id,
        eventType: outboxEvents.eventType,
        lastError: outboxEvents.lastError,
        tenantId: outboxEvents.tenantId,
        tenantName: tenants.name,
        createdAt: outboxEvents.createdAt,
        diedAt: outboxEvents.updatedAt,
      })
      .from(outboxEvents)
      .innerJoin(tenants, eq(tenants.id, outboxEvents.tenantId))
      .where(eq(outboxEvents.status, OUTBOX_STATUSES.DEAD))
      .orderBy(desc(outboxEvents.updatedAt), desc(outboxEvents.id))
      .limit(perPage)
      .offset((page - 1) * perPage);
  }

  async countDeadEvents(): Promise<number> {
    const [{ totalItems }] = await this.dbAdmin
      .select({ totalItems: count() })
      .from(outboxEvents)
      .where(eq(outboxEvents.status, OUTBOX_STATUSES.DEAD));

    return totalItems;
  }

  /** Keeps the handlers that already succeeded, so a replay runs only the ones that failed. */
  async returnDeadEventsToPending(eventIds: UUIDType[]): Promise<UUIDType[]> {
    const pendingEvents = await this.dbAdmin
      .update(outboxEvents)
      .set({
        status: OUTBOX_STATUSES.PENDING,
        attemptCount: 0,
        claimId: null,
        updatedAt: sql`NOW()`,
      })
      .where(and(inArray(outboxEvents.id, eventIds), eq(outboxEvents.status, OUTBOX_STATUSES.DEAD)))
      .returning({ id: outboxEvents.id });

    return pendingEvents.map(({ id }) => id);
  }
}
