import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull, ne, not, or, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import {
  courseAuthoringContextBindings,
  courseAuthoringDrafts,
  courseAuthoringSubscriptions,
} from "src/storage/schema";

import type { Subscriber } from "./course-authoring-delivery.types";
import type { PgColumn } from "drizzle-orm/pg-core";

const subscriptions = courseAuthoringSubscriptions;

// Expire health on the database clock so a dead replica cannot suppress recovery.
function healthyDelivery(binding: PgColumn, tenantId: string) {
  return sql`EXISTS (SELECT 1 FROM ${subscriptions} WHERE ${subscriptions.tenantId}=${tenantId}
    AND ${subscriptions.bindingId}=${binding}
    AND ${subscriptions.healthyUntil} > now())`;
}

export function needsRecovery(binding: PgColumn, tenantId: string) {
  return not(healthyDelivery(binding, tenantId));
}

@Injectable()
export class CourseAuthoringDeliveryRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  /** Match this session, even if a different replica owns its tenant's stream. */
  async coversSession(tenantId: string, sessionId: string): Promise<boolean> {
    const binding = courseAuthoringContextBindings;
    const draft = courseAuthoringDrafts;
    const rows = await unionAll(
      this.db
        .select({ id: binding.id })
        .from(binding)
        .where(
          and(
            eq(binding.tenantId, tenantId),
            eq(binding.sessionId, sessionId),
            healthyDelivery(binding.deliveryBindingId, tenantId),
          ),
        ),
      this.db
        .select({ id: draft.id })
        .from(draft)
        .where(
          and(
            eq(draft.tenantId, tenantId),
            eq(draft.lumaSessionId, sessionId),
            isNull(draft.courseId),
            isNull(draft.expiredAt),
            healthyDelivery(draft.deliveryBindingId, tenantId),
          ),
        ),
    ).limit(1);
    return rows.length > 0;
  }

  /** Read public handles only. No signing material is stored on the tenant. */
  async find(tenantId: string, originHash: string) {
    const [row] = await this.db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.originHash, originHash)))
      .limit(1);
    return row;
  }

  /** A change of credential invalidates the previous replica's health and lease. */
  async remember(tenantId: string, originHash: string, groupHash: string, bindingId: string) {
    const [row] = await this.db
      .insert(subscriptions)
      .values({ tenantId, originHash, groupHash, bindingId })
      .onConflictDoUpdate({
        target: [subscriptions.tenantId, subscriptions.originHash],
        set: { groupHash, bindingId, ownerId: null, leaseUntil: null, healthyUntil: null },
        setWhere: or(
          ne(subscriptions.groupHash, groupHash),
          ne(subscriptions.bindingId, bindingId),
        ),
      })
      .returning();
    // Two replicas may enroll together. An identical retry must preserve the first healthy lease.
    const current = row ?? (await this.find(tenantId, originHash));
    if (!current || current.groupHash !== groupHash || current.bindingId !== bindingId) {
      throw new Error("Course authoring subscription changed during enrollment");
    }
    return current;
  }

  async renew(
    sub: Pick<Subscriber, "tenantId" | "id" | "group" | "bindingId">,
    owner: string,
    healthy: boolean,
  ) {
    const rows = await this.db
      .update(subscriptions)
      .set({
        ownerId: owner,
        leaseUntil: sql`now() + interval '30 seconds'`,
        healthyUntil: healthy ? sql`now() + interval '20 seconds'` : null,
      })
      .where(
        and(
          eq(subscriptions.tenantId, sub.tenantId),
          eq(subscriptions.id, sub.id),
          eq(subscriptions.groupHash, sub.group),
          eq(subscriptions.bindingId, sub.bindingId),
          sql`(${subscriptions.ownerId}=${owner} OR ${subscriptions.leaseUntil} IS NULL OR ${subscriptions.leaseUntil}<=now())`,
        ),
      )
      .returning({ id: subscriptions.id });
    return rows.length === 1;
  }
}
