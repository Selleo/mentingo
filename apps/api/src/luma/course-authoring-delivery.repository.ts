import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull, not, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { courseAuthoringContextBindings, courseAuthoringDrafts, secrets } from "src/storage/schema";

import type { Subscriber } from "./course-authoring-delivery.types";
import type { PgColumn } from "drizzle-orm/pg-core";

// Expire health on the database clock so a dead replica cannot suppress recovery.
function healthyDelivery(binding: PgColumn, tenantId: string) {
  return sql`EXISTS (SELECT 1 FROM ${secrets} WHERE ${secrets.tenantId}=${tenantId}
    AND ${secrets.secretName} LIKE 'authoring-proof-%'
    AND ${secrets.metadata}->>'bindingId'=${binding}::text
    AND (${secrets.metadata}->>'healthyUntil')::timestamptz > now())`;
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

  async renew(sub: Subscriber, owner: string, healthy: boolean) {
    const metadata = secrets.metadata;
    const rows = await this.db
      .update(secrets)
      .set({
        metadata: sql`${metadata} || jsonb_build_object(
      'owner',${owner}::text,'until', now()+interval '30 seconds',
      'healthyUntil',case when ${healthy}::boolean then now()+interval '20 seconds' else now() end)`,
      })
      .where(
        and(
          eq(secrets.tenantId, sub.tenantId),
          eq(secrets.id, sub.id),
          sql`${metadata}->>'group'=${sub.group} AND ${metadata}->>'bindingId'=${sub.member.bindingId}
          AND (${metadata}->>'owner'=${owner} OR ${metadata}->>'until' IS NULL OR (${metadata}->>'until')::timestamptz<=now())`,
        ),
      )
      .returning({ id: secrets.id });
    return rows.length === 1;
  }
}
